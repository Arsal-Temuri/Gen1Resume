import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AuthGate } from './components/auth/AuthGate';
import { Button } from './components/shared/ui';
import { useAuth } from './contexts/AuthContext';
import { useTheme } from './hooks/useTheme';
import { normalizePathname, resolveRouteKind } from './seo/catalog';
import { syncClientDocumentSeo } from './seo/navigation';

// Code-split authenticated workspace & secondary public pages so the landing page stays ultra-light
const AuthenticatedWorkspace = lazy(() =>
  import('./components/workspace/AuthenticatedWorkspace').then((m) => ({
    default: m.AuthenticatedWorkspace,
  }))
);
const PublicPageView = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.PublicPageView }))
);

const PageSuspenseFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F9F8F4] text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
    <div className="flex items-center gap-2.5 text-sm text-[#52525B] dark:text-[#A1A1AA]">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading…</span>
    </div>
  </div>
);

export function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/'
  );

  const {
    theme,
    settings,
    setTheme,
    toggleTheme,
    updateSettings,
    resetSettings,
    replaceSettings,
  } = useTheme();

  const {
    firebaseUser,
    account,
    authLoading,
    hasSessionHint,
    authError,
    signingIn,
    preloadAuthRuntime,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const isSignedIn = Boolean(firebaseUser && account);

  // Sync browser back/forward history with React route state
  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keep signed-in sessions anchored on /app so browser refreshes always restore the workspace cleanly
  useEffect(() => {
    if (isSignedIn && pathname === '/') {
      if (typeof window !== 'undefined' && normalizePathname(window.location.pathname) === '/') {
        window.history.replaceState({}, '', '/app');
      }
      setPathname('/app');
    }
  }, [isSignedIn, pathname]);

  // Keep document <title>, meta description, canonical, and OG tags in sync on SPA transitions
  useEffect(() => {
    syncClientDocumentSeo(isSignedIn && pathname === '/' ? '/app' : pathname);
  }, [pathname, isSignedIn]);

  const navigatePath = useCallback((nextPath: string) => {
    const normalized = normalizePathname(nextPath);
    if (typeof window !== 'undefined') {
      if (normalizePathname(window.location.pathname) !== normalized) {
        window.history.pushState({}, '', normalized);
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setPathname(normalized);
  }, []);

  const handleSignIn = useCallback(async () => {
    const succeeded = await signInWithGoogle();
    if (!succeeded) return;
    navigatePath('/app');
  }, [navigatePath, signInWithGoogle]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    navigatePath('/');
  }, [navigatePath, signOutUser]);

  const routeKind = resolveRouteKind(pathname);

  // Secondary public pages & 404 ALWAYS render immediately without waiting on Firebase Auth
  if (routeKind !== 'home' && routeKind !== 'app') {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <Suspense fallback={<PageSuspenseFallback />}>
          <PublicPageView
            routeId={routeKind}
            isSignedIn={isSignedIn}
            signingIn={signingIn}
            onSignIn={() => void handleSignIn()}
            onOpenWorkspace={() => navigatePath('/app')}
            onNavigatePath={navigatePath}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  // Restore active sessions smoothly without flashing the logged-out landing page.
  // Anonymous first-time visitors and search crawlers on "/" (hasSessionHint === false) skip this completely.
  const isRestoringSession =
    (authLoading && (routeKind === 'app' || hasSessionHint)) ||
    (Boolean(firebaseUser) && !account && !authError);

  if (isRestoringSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F4] text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
        <div className="flex items-center gap-2.5 text-sm text-[#52525B] dark:text-[#A1A1AA]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Restoring your workspace…</span>
        </div>
      </div>
    );
  }

  // If the user is authenticated with Firebase but Firestore had a transient failure, let them retry instead of dropping to logged-out screen
  if (firebaseUser && !account && authError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F4] text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA] px-4">
        <div className="max-w-md w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h1 className="text-base font-semibold">Couldn&apos;t reconnect to your workspace</h1>
              <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                {authError}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => void handleSignOut()}>
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign Out
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.reload();
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !account) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthGate
          theme={theme}
          signingIn={signingIn}
          authError={authError}
          onPreloadSignIn={preloadAuthRuntime}
          onSignIn={() => void handleSignIn()}
          onDismissError={clearAuthError}
          onNavigatePath={navigatePath}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <Suspense fallback={<PageSuspenseFallback />}>
        <AuthenticatedWorkspace
          account={account}
          theme={theme}
          settings={settings}
          setTheme={setTheme}
          toggleTheme={toggleTheme}
          updateSettings={updateSettings}
          resetSettings={resetSettings}
          replaceSettings={replaceSettings}
          onNavigatePath={navigatePath}
          onSignOut={handleSignOut}
        />
      </Suspense>
    </MotionConfig>
  );
}

export default App;
