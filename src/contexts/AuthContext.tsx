import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, authPersistenceReady, googleProvider } from '../firebase';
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

const SESSION_HINT_KEY = 'gen1resume:v1:session_hint';
const ACCOUNT_CACHE_KEY = 'gen1resume:v1:account_cache';

function readSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionHint(signedIn: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (signedIn) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function readCachedAccount(uid: string): UserAccountRecord | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(ACCOUNT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserAccountRecord;
    if (parsed && typeof parsed === 'object' && parsed.uid === uid && typeof parsed.email === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedAccount(record: UserAccountRecord | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (record) {
      window.sessionStorage.setItem(ACCOUNT_CACHE_KEY, JSON.stringify(record));
    } else {
      window.sessionStorage.removeItem(ACCOUNT_CACHE_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccountRecord | null;
  planConfigs: Record<PlanTier, PlanConfigRecord>;
  usageEvents: UsageEventRecord[];
  authLoading: boolean;
  hasSessionHint: boolean;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<boolean>;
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
  const [hasSessionHint, setHasSessionHint] = useState<boolean>(() => readSessionHint());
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
    let unsubAuth: (() => void) | null = null;
    let cancelled = false;
    let latestRunId = 0;

    const cleanupSubscriptions = () => {
      unsubAccount?.();
      unsubPlans?.();
      unsubUsage?.();
      unsubAccount = null;
      unsubPlans = null;
      unsubUsage = null;
    };

    const attachLiveSubscriptions = (uid: string, runId: number) => {
      if (cancelled || runId !== latestRunId) return;
      unsubAccount = subscribeUserAccount(
        uid,
        (nextAccount) => {
          if (cancelled || runId !== latestRunId) return;
          setAccount(nextAccount);
          writeCachedAccount(nextAccount);
          setAuthError(null);
          setAuthLoading(false);
        },
        (err) => {
          console.warn('Account subscription error:', err);
          if (!cancelled && runId === latestRunId) {
            setAuthError(formatFriendlyAccountError(err));
          }
        }
      );

      unsubPlans = subscribePlanConfigs(
        (nextPlans) => {
          if (!cancelled && runId === latestRunId) setPlanConfigs(nextPlans);
        },
        (err) => {
          console.error('Plan config subscription warning:', err);
        }
      );

      unsubUsage = subscribeUserUsageEvents(
        uid,
        (nextEvents) => {
          if (!cancelled && runId === latestRunId) setUsageEvents(nextEvents);
        },
        (err) => {
          console.error('Usage event subscription warning:', err);
        }
      );
    };

    void authPersistenceReady.finally(() => {
      if (cancelled) return;

      unsubAuth = onAuthStateChanged(auth, async (user) => {
        const runId = ++latestRunId;
        cleanupSubscriptions();
        setFirebaseUser(user);

        if (!user) {
          setAccount(null);
          setUsageEvents([]);
          setPlanConfigs(DEFAULT_PLAN_CONFIGS);
          writeSessionHint(false);
          writeCachedAccount(null);
          setHasSessionHint(false);
          setAuthLoading(false);
          return;
        }

        if (!user.emailVerified) {
          setAuthError('Your Google account email must be verified before accessing Gen1Resume.');
          setAccount(null);
          writeSessionHint(false);
          writeCachedAccount(null);
          setHasSessionHint(false);
          setAuthLoading(false);
          return;
        }

        writeSessionHint(true);
        setHasSessionHint(true);
        setAuthError(null);

        // Immediately hydrate from same-tab cache when refreshing so UI never drops to logged-out screen
        const cached = readCachedAccount(user.uid);
        if (cached) {
          setAccount(cached);
          setAuthLoading(false);
        } else {
          setAuthLoading(true);
        }

        try {
          const bootstrapped = await bootstrapOrSyncUserAccount(user);
          if (cancelled || runId !== latestRunId) return;
          setAccount(bootstrapped);
          writeCachedAccount(bootstrapped);
          attachLiveSubscriptions(user.uid, runId);
        } catch (err) {
          console.warn('Account initialization error:', err);
          if (!cancelled && runId === latestRunId) {
            // Still attach live listeners so transient Firestore hiccups auto-recover without logging user out
            attachLiveSubscriptions(user.uid, runId);
            if (!cached) {
              setAuthError(formatFriendlyAccountError(err));
            }
          }
        } finally {
          if (!cancelled && runId === latestRunId) setAuthLoading(false);
        }
      });
    });

    return () => {
      cancelled = true;
      cleanupSubscriptions();
      unsubAuth?.();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await authPersistenceReady;
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      const friendlyMessage = formatFriendlyAuthError(err);
      if (friendlyMessage) {
        console.warn('Google sign-in error:', err);
      }
      setAuthError(friendlyMessage);
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    writeSessionHint(false);
    writeCachedAccount(null);
    setHasSessionHint(false);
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
      setAccount((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, displayName: nextName };
        writeCachedAccount(updated);
        return updated;
      });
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
      hasSessionHint,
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
      hasSessionHint,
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
