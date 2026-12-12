import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Ban, CloudUpload, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthGate } from './components/auth/AuthGate';
import { TopNav, type AppPage } from './components/navigation/TopNav';
import { SiteFooter } from './components/shared/SiteFooter';
import { ToastContainer } from './components/shared/ToastContainer';
import { Button } from './components/shared/ui';
import { useAuth } from './contexts/AuthContext';
import { useMasterProfile } from './hooks/useMasterProfile';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useVersionHistory } from './hooks/useVersionHistory';
import type { ActiveWorkspaceState } from './pages/TailoringStudio';
import { normalizePathname, resolveRouteKind } from './seo/catalog';
import { syncClientDocumentSeo } from './seo/navigation';
import { resetAllStoredData } from './services/storageService';
import type { VersionSnapshot } from './types/history';

// Code-split authenticated workspace & secondary public pages so the landing page loads fast
const AccountProfilePage = lazy(() =>
  import('./pages/AccountProfilePage').then((m) => ({ default: m.AccountProfilePage }))
);
const AdminConsolePage = lazy(() =>
  import('./pages/AdminConsolePage').then((m) => ({ default: m.AdminConsolePage }))
);
const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const MasterProfilePage = lazy(() =>
  import('./pages/MasterProfile').then((m) => ({ default: m.MasterProfilePage }))
);
const PlansBillingPage = lazy(() =>
  import('./pages/PlansBillingPage').then((m) => ({ default: m.PlansBillingPage }))
);
const PublicPageView = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.PublicPageView }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const TailoringStudio = lazy(() =>
  import('./pages/TailoringStudio').then((m) => ({ default: m.TailoringStudio }))
);
const VersionHistoryPage = lazy(() =>
  import('./pages/VersionHistory').then((m) => ({ default: m.VersionHistoryPage }))
);

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const PageSuspenseFallback: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center">
    <div className="flex items-center gap-2.5 text-sm text-[#52525B] dark:text-[#A1A1AA]">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading…</span>
    </div>
  </div>
);

function createEmptyWorkspace(defaultFocusDirective = ''): ActiveWorkspaceState {
  return {
    jobDescription: {
      targetRole: '',
      companyName: '',
      rawText: '',
      focusDirective: defaultFocusDirective,
    },
    resume: null,
    auditReport: null,
    matchScoreResult: null,
    sourceFactIds: [],
    factsSnapshot: null,
    loadedVersionId: null,
    userEdits: [],
    hasUnsavedEdits: false,
  };
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const ACTIVE_PAGE_STORAGE_KEY = 'gen1resume:v1:active_page';
const VALID_APP_PAGES: ReadonlySet<AppPage> = new Set([
  'dashboard',
  'profile',
  'studio',
  'history',
  'plans',
  'account',
  'settings',
  'admin',
]);

function readStoredActivePage(): AppPage {
  try {
    if (typeof window === 'undefined') return 'dashboard';
    const stored = window.sessionStorage.getItem(ACTIVE_PAGE_STORAGE_KEY) as AppPage | null;
    if (stored && VALID_APP_PAGES.has(stored)) {
      return stored;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return 'dashboard';
}

function writeStoredActivePage(page: AppPage | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (page) {
      window.sessionStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, page);
    } else {
      window.sessionStorage.removeItem(ACTIVE_PAGE_STORAGE_KEY);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/'
  );
  const [activePage, setActivePage] = useState<AppPage>(() => readStoredActivePage());
  const {
    theme,
    settings,
    setTheme,
    toggleTheme,
    updateSettings,
    resetSettings,
    replaceSettings,
  } = useTheme();
  const { toasts, pushToast, dismissToast } = useToast();

  const {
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
    clearAuthError,
  } = useAuth();

  const isSignedIn = Boolean(firebaseUser && account);
  const isSuspended = account?.status === 'suspended';
  const activeUid = account?.uid ?? null;
  const prevUidRef = useRef<string | null>(null);

  const masterProfile = useMasterProfile(activeUid, isSuspended);
  const versionHistory = useVersionHistory(activeUid, isSuspended);

  const [workspace, setWorkspace] = useState<ActiveWorkspaceState>(() =>
    createEmptyWorkspace(settings.defaultFocusDirective ?? '')
  );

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
    writeStoredActivePage(null);
    setActivePage('dashboard');
    await signOutUser();
    navigatePath('/');
  }, [navigatePath, signOutUser]);

  // Persist active workspace tab in sessionStorage so refreshes keep the user's current view
  useEffect(() => {
    if (isSignedIn) {
      writeStoredActivePage(activePage);
    }
  }, [activePage, isSignedIn]);

  // Reset workspace only when switching accounts or signing out (not during initial reload hydration)
  useEffect(() => {
    const prevUid = prevUidRef.current;
    if (prevUid && prevUid !== activeUid) {
      setWorkspace(createEmptyWorkspace(settings.defaultFocusDirective ?? ''));
      setActivePage('dashboard');
      writeStoredActivePage(null);
    }
    prevUidRef.current = activeUid;
  }, [activeUid]);

  // Apply updated defaultFocusDirective when studio form is still blank
  useEffect(() => {
    const directive = settings.defaultFocusDirective ?? '';
    setWorkspace((prev) => {
      if (
        prev.resume ||
        prev.jobDescription.rawText.trim() ||
        prev.jobDescription.targetRole.trim() ||
        prev.jobDescription.companyName.trim() ||
        prev.jobDescription.focusDirective === directive
      ) {
        return prev;
      }
      return {
        ...prev,
        jobDescription: {
          ...prev.jobDescription,
          focusDirective: directive,
        },
      };
    });
  }, [settings.defaultFocusDirective]);

  useEffect(() => {
    if (!workspace.hasUnsavedEdits || settings.warnOnUnsavedLeave === false) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [workspace.hasUnsavedEdits, settings.warnOnUnsavedLeave]);

  const entitlements = getEntitlements(versionHistory.versions.length);

  // Guard admin page navigation if role is revoked live
  useEffect(() => {
    if (activePage === 'admin' && !entitlements.canAccessAdminConsole) {
      setActivePage('dashboard');
    }
  }, [activePage, entitlements.canAccessAdminConsole]);

  const navigateTo = useCallback((page: AppPage) => {
    setActivePage((current) => {
      if (current === page) return current;
      if (typeof window !== 'undefined' && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      return page;
    });
  }, []);

  const storageWarnings = [
    masterProfile.storageWarning,
    versionHistory.storageWarning,
  ].filter((w): w is string => Boolean(w));

  const handleOpenVersion = useCallback(
    (version: VersionSnapshot) => {
      setWorkspace({
        jobDescription: deepClone(version.jobDescription),
        resume: deepClone(version.resume),
        auditReport: deepClone(version.auditReport),
        matchScoreResult: deepClone(version.matchScoreResult),
        sourceFactIds: [...version.sourceFactIds],
        factsSnapshot: deepClone(version.profileSnapshot),
        loadedVersionId: version.versionId,
        userEdits: deepClone(version.userEdits),
        hasUnsavedEdits: false,
      });
      navigateTo('studio');
      pushToast(`Reopened "${version.targetRole}"`, {
        description: 'Restored exact saved snapshot and historical source facts.',
        tone: 'neutral',
      });
    },
    [navigateTo, pushToast]
  );

  const handleResetAllData = useCallback(() => {
    resetAllStoredData();
    resetSettings();
    masterProfile.commitProfile(null);
    masterProfile.clearStorageWarning();
    versionHistory.commitVersions([]);
    versionHistory.clearStorageWarning();
    setWorkspace(createEmptyWorkspace(''));
  }, [masterProfile, resetSettings, versionHistory]);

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
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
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
          signingIn={signingIn}
          authError={authError}
          onSignIn={() => void handleSignIn()}
          onDismissError={clearAuthError}
          onNavigatePath={navigatePath}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <div className="min-h-screen flex flex-col bg-white text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
        <TopNav
          activePage={activePage}
          onNavigate={navigateTo}
          profileStats={masterProfile.stats}
          theme={theme}
          onToggleTheme={toggleTheme}
          account={account}
          entitlements={entitlements}
          onSignOut={() => void handleSignOut()}
        />

        {/* Account Suspended Banner */}
        {isSuspended && (
          <div
            role="alert"
            className="border-b border-[#FECACA] bg-[#FEF2F2] dark:bg-red-950/70 dark:border-red-900/70 no-print"
          >
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2.5 text-xs text-[#DC2626] dark:text-red-300">
              <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Account Suspended:</strong> Cloud writes and AI operations are disabled by an
                administrator. You can still view or export your existing data in read-only mode.
              </span>
            </div>
          </div>
        )}

        {/* Optional 1-click Local Draft Cloud Migration Banner */}
        {!isSuspended && masterProfile.localDraftCandidate && !masterProfile.profile && (
          <div className="border-b border-[#E4E4E7] bg-[#FAFAFA] dark:bg-[#18181B] dark:border-[#27272A] no-print">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2 text-[#09090B] dark:text-[#FAFAFA]">
                <CloudUpload className="w-4 h-4 shrink-0 mt-0.5 text-[#52525B]" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Previous local browser Master Profile found</p>
                  <p className="text-[#52525B] dark:text-[#A1A1AA]">
                    Import your pre-existing local profile into your private cloud vault for{' '}
                    {account.email}, or dismiss to start fresh.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="ghost" onClick={masterProfile.dismissLocalDraft}>
                  Dismiss
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    masterProfile.importLocalDraftToCloud();
                    pushToast('Imported local Master Profile to cloud vault', {
                      description: 'Your facts are now synced privately in Firestore.',
                      tone: 'success',
                    });
                  }}
                >
                  Import to Cloud Vault
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Cloud / Storage Sync Notice Banner */}
        {storageWarnings.length > 0 && (
          <div
            role="alert"
            className="border-b border-[#FECACA] bg-[#FEF2F2] dark:bg-red-950/60 dark:border-red-900/70 no-print"
          >
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#DC2626] dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Cloud sync notice</p>
                  <p className="break-words">{storageWarnings.join(' ')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    masterProfile.clearStorageWarning();
                    versionHistory.clearStorageWarning();
                  }}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <Suspense fallback={<PageSuspenseFallback />}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activePage}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              >
                {activePage === 'dashboard' && (
                  <Dashboard
                    profile={masterProfile.profile}
                    profileStats={masterProfile.stats}
                    versions={versionHistory.versions}
                    averageVerificationScore={versionHistory.averageVerificationScore}
                    latestActivityDate={versionHistory.latestActivityDate}
                    userName={account.displayName}
                    entitlements={entitlements}
                    onNavigate={navigateTo}
                    onLoadSampleProfile={() => {
                      masterProfile.loadSampleProfile();
                      pushToast('Sample CS Graduate Profile loaded', {
                        description: 'Review and approve facts in your Master Profile Vault.',
                        tone: 'success',
                      });
                    }}
                    onOpenVersion={handleOpenVersion}
                  />
                )}

                {activePage === 'profile' && (
                  <MasterProfilePage
                    profile={masterProfile.profile}
                    stats={masterProfile.stats}
                    onReplaceFromExtracted={(data, source) => {
                      masterProfile.replaceFromExtracted(data, source, false);
                    }}
                    onMergeFromExtracted={(data, source) =>
                      masterProfile.mergeFromExtracted(data, source)
                    }
                    onLoadSample={masterProfile.loadSampleProfile}
                    onSetFactStatus={masterProfile.setFactStatus}
                    onApproveAllPending={masterProfile.approveAllPending}
                    onEditFact={masterProfile.editFactContent}
                    onDeleteFact={masterProfile.deleteFact}
                    onUpsertHeaderField={masterProfile.upsertHeaderField}
                    onAddManualFact={masterProfile.addManualFact}
                    onAddExperienceEntry={masterProfile.addExperienceEntry}
                    onAddProjectEntry={masterProfile.addProjectEntry}
                    onAddEducationEntry={masterProfile.addEducationEntry}
                    onAddCredentialEntry={masterProfile.addCredentialEntry}
                    onGoToStudio={() => navigateTo('studio')}
                    onGoToPlans={() => navigateTo('plans')}
                    entitlements={entitlements}
                    onNotify={pushToast}
                  />
                )}

                {activePage === 'studio' && (
                  <TailoringStudio
                    profile={masterProfile.profile}
                    profileStats={masterProfile.stats}
                    workspace={workspace}
                    onWorkspaceChange={setWorkspace}
                    onSaveVersion={versionHistory.saveNewVersion}
                    onGoToProfile={() => navigateTo('profile')}
                    onGoToPlans={() => navigateTo('plans')}
                    entitlements={entitlements}
                    autoSaveVersions={settings.autoSaveVersions !== false}
                    onNotify={pushToast}
                  />
                )}

                {activePage === 'history' && (
                  <VersionHistoryPage
                    profile={masterProfile.profile}
                    versions={versionHistory.versions}
                    settings={settings}
                    onOpenVersion={handleOpenVersion}
                    onDuplicateVersion={versionHistory.duplicateVersion}
                    onUpdateVersionTracking={versionHistory.updateVersionTracking}
                    onDeleteVersion={versionHistory.deleteVersion}
                    onRestoreBackup={(restored) => {
                      masterProfile.commitProfile(restored.profile);
                      versionHistory.commitVersions(restored.versions);
                      replaceSettings(restored.settings);
                    }}
                    onResetAllData={handleResetAllData}
                    onGoToStudio={() => navigateTo('studio')}
                    onGoToPlans={() => navigateTo('plans')}
                    entitlements={entitlements}
                    onNotify={pushToast}
                  />
                )}

                {activePage === 'plans' && (
                  <PlansBillingPage
                    account={account}
                    entitlements={entitlements}
                    planConfigs={planConfigs}
                    usageEvents={usageEvents}
                    savedVersionsCount={versionHistory.versions.length}
                    onNavigateToAdmin={
                      entitlements.canAccessAdminConsole ? () => navigateTo('admin') : undefined
                    }
                  />
                )}

                {activePage === 'account' && (
                  <AccountProfilePage
                    account={account}
                    entitlements={entitlements}
                    profile={masterProfile.profile}
                    profileStats={masterProfile.stats}
                    versions={versionHistory.versions}
                    usageEvents={usageEvents}
                    averageVerificationScore={versionHistory.averageVerificationScore}
                    onUpdateDisplayName={(displayName) => updateAccountProfile({ displayName })}
                    onNavigate={navigateTo}
                    onNotify={pushToast}
                  />
                )}

                {activePage === 'settings' && (
                  <SettingsPage
                    account={account}
                    entitlements={entitlements}
                    profile={masterProfile.profile}
                    versions={versionHistory.versions}
                    settings={settings}
                    onSetTheme={setTheme}
                    onUpdateSettings={updateSettings}
                    onResetSettings={resetSettings}
                    onRestoreBackup={(restored) => {
                      masterProfile.commitProfile(restored.profile);
                      versionHistory.commitVersions(restored.versions);
                      replaceSettings(restored.settings);
                    }}
                    onResetAllData={handleResetAllData}
                    onSignOut={() => void handleSignOut()}
                    onNotify={pushToast}
                  />
                )}

                {activePage === 'admin' && (
                  <AdminConsolePage
                    actor={account}
                    entitlements={entitlements}
                    planConfigs={planConfigs}
                    onNotify={pushToast}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>

        <SiteFooter variant="compact" onNavigatePath={navigatePath} />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}

export default App;
