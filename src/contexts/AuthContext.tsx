import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  bootstrapOrSyncUserAccount,
  subscribePlanConfigs,
  subscribeUserAccount,
  subscribeUserUsageEvents,
  updateOwnUserProfile,
} from '../services/firestoreService';
import { setGeminiAuthTokenProvider } from '../services/geminiService';
import type {
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  UsageEventRecord,
  UserAccountRecord,
} from '../types/rbac';
import { computeEntitlements, DEFAULT_PLAN_CONFIGS } from '../utils/rbac';
import { formatFriendlyAccountError, formatFriendlyAuthError } from '../utils/authErrors';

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
  updateAccountProfile: (patch: { displayName: string }) => Promise<void>;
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
            console.warn('Account subscription error:', err);
            if (!cancelled) setAuthError(formatFriendlyAccountError(err));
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
        console.warn('Account initialization error:', err);
        if (!cancelled) {
          setAuthError(formatFriendlyAccountError(err));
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
      const friendlyMessage = formatFriendlyAuthError(err);
      if (friendlyMessage) {
        console.warn('Google sign-in error:', err);
      }
      setAuthError(friendlyMessage);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const updateAccountProfile = useCallback(
    async (patch: { displayName: string }) => {
      if (!account) {
        throw new Error('Please sign in to update your profile.');
      }
      const nextName = patch.displayName.trim().slice(0, 120);
      if (!nextName) {
        throw new Error('Display name cannot be empty.');
      }
      await updateOwnUserProfile(account.uid, {
        displayName: nextName,
        photoURL: account.photoURL,
      });
      if (auth.currentUser) {
        try {
          await updateProfile(auth.currentUser, { displayName: nextName });
        } catch {
          // Non-fatal if Auth profile sync is throttled; Firestore is the source of truth
        }
      }
      setAccount((prev) => (prev ? { ...prev, displayName: nextName } : prev));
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
      updateAccountProfile,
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
      updateAccountProfile,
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
