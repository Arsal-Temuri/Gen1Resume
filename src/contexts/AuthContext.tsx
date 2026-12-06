import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  bootstrapOrSyncUserAccount,
  recordMeteredAiUsage,
  subscribePlanConfigs,
  subscribeUserAccount,
  subscribeUserUsageEvents,
} from '../services/firestoreService';
import { setGeminiAuthTokenProvider } from '../services/geminiService';
import type {
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  UsageActionType,
  UsageEventRecord,
  UserAccountRecord,
} from '../types/rbac';
import { computeEntitlements, DEFAULT_PLAN_CONFIGS } from '../utils/rbac';

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccountRecord | null;
  planConfigs: Record<PlanTier, PlanConfigRecord>;
  usageEvents: UsageEventRecord[];
  authLoading: boolean;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  recordAiUsage: (action: UsageActionType, targetLabel: string) => Promise<void>;
  getEntitlements: (savedVersionsCount: number) => EffectiveEntitlements;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountRecord | null>(null);
  const [planConfigs, setPlanConfigs] = useState<Record<PlanTier, PlanConfigRecord>>(
    DEFAULT_PLAN_CONFIGS
  );
  const [usageEvents, setUsageEvents] = useState<UsageEventRecord[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Wire Bearer token provider for all /api/gemini/* server calls
  useEffect(() => {
    setGeminiAuthTokenProvider(async () => {
      const current = auth.currentUser;
      if (!current) return null;
      return current.getIdToken();
    });
    return () => setGeminiAuthTokenProvider(null);
  }, []);

  useEffect(() => {
    let unsubAccount: (() => void) | null = null;
    let unsubPlans: (() => void) | null = null;
    let unsubUsage: (() => void) | null = null;
    let cancelled = false;

    const cleanupSubscriptions = () => {
      unsubAccount?.();
      unsubPlans?.();
      unsubUsage?.();
      unsubAccount = null;
      unsubPlans = null;
      unsubUsage = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupSubscriptions();
      setFirebaseUser(user);

      if (!user) {
        setAccount(null);
        setUsageEvents([]);
        setPlanConfigs(DEFAULT_PLAN_CONFIGS);
        setAuthLoading(false);
        return;
      }

      if (!user.emailVerified) {
        setAuthError('Your Google account email must be verified before accessing Gen1Resume.');
        setAccount(null);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      setAuthError(null);

      try {
        const bootstrapped = await bootstrapOrSyncUserAccount(user);
        if (cancelled) return;
        setAccount(bootstrapped);

        unsubAccount = subscribeUserAccount(
          user.uid,
          (nextAccount) => {
            if (!cancelled) setAccount(nextAccount);
          },
          (err) => {
            if (!cancelled) setAuthError(err.message);
          }
        );

        unsubPlans = subscribePlanConfigs(
          (nextPlans) => {
            if (!cancelled) setPlanConfigs(nextPlans);
          },
          (err) => {
            console.error('Plan config subscription warning:', err);
          }
        );

        unsubUsage = subscribeUserUsageEvents(
          user.uid,
          (nextEvents) => {
            if (!cancelled) setUsageEvents(nextEvents);
          },
          (err) => {
            console.error('Usage event subscription warning:', err);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to initialize your account profile. Please sign in again.'
          );
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    });

    return () => {
      cancelled = true;
      cleanupSubscriptions();
      unsubAuth();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.'
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const recordAiUsage = useCallback(
    async (action: UsageActionType, targetLabel: string) => {
      if (!account) return;
      await recordMeteredAiUsage(account, action, targetLabel);
    },
    [account]
  );

  const getEntitlements = useCallback(
    (savedVersionsCount: number): EffectiveEntitlements =>
      computeEntitlements(account, planConfigs, savedVersionsCount),
    [account, planConfigs]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      account,
      planConfigs,
      usageEvents,
      authLoading,
      authError,
      signingIn,
      signInWithGoogle,
      signOutUser,
      recordAiUsage,
      getEntitlements,
      clearAuthError: () => setAuthError(null),
    }),
    [
      firebaseUser,
      account,
      planConfigs,
      usageEvents,
      authLoading,
      authError,
      signingIn,
      signInWithGoogle,
      signOutUser,
      recordAiUsage,
      getEntitlements,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
