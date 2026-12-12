import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import { normalizePathname } from '../seo/catalog';
import type {
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  UsageEventRecord,
  UserAccountRecord,
} from '../types/rbac';
import { computeEntitlements, DEFAULT_PLAN_CONFIGS } from '../utils/rbac';
import { formatFriendlyAccountError, formatFriendlyAuthError } from '../utils/authErrors';

type AuthRuntimeModule = typeof import('../services/authRuntime');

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
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.uid === uid &&
      typeof parsed.email === 'string'
    ) {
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

function shouldLoadAuthImmediately(): boolean {
  if (typeof window === 'undefined') return false;
  if (readSessionHint()) return true;
  return normalizePathname(window.location.pathname) === '/app';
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
  preloadAuthRuntime: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateAccountProfile: (patch: { displayName: string }) => Promise<void>;
  getEntitlements: (savedVersionsCount: number) => EffectiveEntitlements;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialNeedsAuth = useMemo(() => shouldLoadAuthImmediately(), []);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountRecord | null>(null);
  const [planConfigs, setPlanConfigs] = useState<Record<PlanTier, PlanConfigRecord>>(
    DEFAULT_PLAN_CONFIGS
  );
  const [usageEvents, setUsageEvents] = useState<UsageEventRecord[]>([]);
  const [authLoading, setAuthLoading] = useState<boolean>(initialNeedsAuth);
  const [hasSessionHint, setHasSessionHint] = useState<boolean>(() => readSessionHint());
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const runtimePromiseRef = useRef<Promise<AuthRuntimeModule> | null>(null);
  const listenerInitializedRef = useRef(false);
  const mountedRef = useRef(true);
  const cleanupRef = useRef<(() => void) | null>(null);

  const loadRuntime = useCallback((): Promise<AuthRuntimeModule> => {
    if (!runtimePromiseRef.current) {
      runtimePromiseRef.current = import('../services/authRuntime');
    }
    return runtimePromiseRef.current;
  }, []);

  const ensureAuthListener = useCallback(async (): Promise<AuthRuntimeModule> => {
    const rt = await loadRuntime();
    if (listenerInitializedRef.current || !mountedRef.current) {
      return rt;
    }
    listenerInitializedRef.current = true;

    rt.setGeminiAuthTokenProvider(async () => {
      const current = rt.auth.currentUser;
      if (!current) return null;
      return current.getIdToken();
    });

    let unsubAccount: (() => void) | null = null;
    let unsubPlans: (() => void) | null = null;
    let unsubUsage: (() => void) | null = null;
    let unsubAuth: (() => void) | null = null;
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
      if (!mountedRef.current || runId !== latestRunId) return;
      unsubAccount = rt.subscribeUserAccount(
        uid,
        (nextAccount) => {
          if (!mountedRef.current || runId !== latestRunId) return;
          setAccount(nextAccount);
          writeCachedAccount(nextAccount);
          setAuthError(null);
          setAuthLoading(false);
        },
        (err) => {
          console.warn('Account subscription error:', err);
          if (mountedRef.current && runId === latestRunId) {
            setAuthError(formatFriendlyAccountError(err));
          }
        }
      );

      unsubPlans = rt.subscribePlanConfigs(
        (nextPlans) => {
          if (mountedRef.current && runId === latestRunId) setPlanConfigs(nextPlans);
        },
        (err) => {
          console.error('Plan config subscription warning:', err);
        }
      );

      unsubUsage = rt.subscribeUserUsageEvents(
        uid,
        (nextEvents) => {
          if (mountedRef.current && runId === latestRunId) setUsageEvents(nextEvents);
        },
        (err) => {
          console.error('Usage event subscription warning:', err);
        }
      );
    };

    await rt.authPersistenceReady;
    if (!mountedRef.current) return rt;

    unsubAuth = rt.onAuthStateChanged(rt.auth, async (user) => {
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
        const bootstrapped = await rt.bootstrapOrSyncUserAccount(user);
        if (!mountedRef.current || runId !== latestRunId) return;
        setAccount(bootstrapped);
        writeCachedAccount(bootstrapped);
        attachLiveSubscriptions(user.uid, runId);
      } catch (err) {
        console.warn('Account initialization error:', err);
        if (mountedRef.current && runId === latestRunId) {
          attachLiveSubscriptions(user.uid, runId);
          if (!cached) {
            setAuthError(formatFriendlyAccountError(err));
          }
        }
      } finally {
        if (mountedRef.current && runId === latestRunId) setAuthLoading(false);
      }
    });

    cleanupRef.current = () => {
      cleanupSubscriptions();
      unsubAuth?.();
      rt.setGeminiAuthTokenProvider(null);
    };

    return rt;
  }, [loadRuntime]);

  useEffect(() => {
    mountedRef.current = true;
    if (initialNeedsAuth) {
      void ensureAuthListener().catch((err) => {
        console.warn('Auth runtime initialization failed:', err);
        if (mountedRef.current) {
          setAuthError('Unable to initialize authentication right now. Please refresh and try again.');
          setAuthLoading(false);
        }
      });
    }
    return () => {
      mountedRef.current = false;
      cleanupRef.current?.();
      cleanupRef.current = null;
      listenerInitializedRef.current = false;
    };
  }, [ensureAuthListener, initialNeedsAuth]);

  const preloadAuthRuntime = useCallback(() => {
    void loadRuntime();
  }, [loadRuntime]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const rt = await ensureAuthListener();
      await rt.authPersistenceReady;
      await rt.signInWithPopup(rt.auth, rt.googleProvider);
      return true;
    } catch (err) {
      const friendlyMessage = formatFriendlyAuthError(err);
      if (friendlyMessage) {
        console.warn('Google sign-in error:', err);
      }
      setAuthError(friendlyMessage);
      return false;
    } finally {
      if (mountedRef.current) {
        setSigningIn(false);
      }
    }
  }, [ensureAuthListener]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    writeSessionHint(false);
    writeCachedAccount(null);
    setHasSessionHint(false);
    if (runtimePromiseRef.current) {
      const rt = await runtimePromiseRef.current;
      await rt.signOut(rt.auth);
    }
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
      const rt = await ensureAuthListener();
      await rt.updateOwnUserProfile(account.uid, {
        displayName: nextName,
        photoURL: account.photoURL,
      });
      if (rt.auth.currentUser) {
        try {
          await rt.updateProfile(rt.auth.currentUser, { displayName: nextName });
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
    [account, ensureAuthListener]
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
      preloadAuthRuntime,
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
      preloadAuthRuntime,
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
