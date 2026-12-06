import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, CloudUpload, Loader2 } from 'lucide-react';
import { AuthGate } from './components/auth/AuthGate';
import { TopNav, type AppPage } from './components/navigation/TopNav';
import { ToastContainer } from './components/shared/ToastContainer';
import { Button } from './components/shared/ui';
import { SiteFooter } from './components/shared/SiteFooter';
import { useAuth } from './contexts/AuthContext';
import { useMasterProfile } from './hooks/useMasterProfile';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useVersionHistory } from './hooks/useVersionHistory';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { Dashboard } from './pages/Dashboard';
import { MasterProfilePage } from './pages/MasterProfile';
import { PlansBillingPage } from './pages/PlansBillingPage';
import { TailoringStudio, type ActiveWorkspaceState } from './pages/TailoringStudio';
import { VersionHistoryPage } from './pages/VersionHistory';
import { resetAllStoredData } from './services/storageService';
import type { VersionSnapshot } from './types/history';

const EMPTY_WORKSPACE: ActiveWorkspaceState = {
  jobDescription: {
    targetRole: '',
    companyName: '',
    rawText: '',
    focusDirective: '',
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

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function App() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const { theme, settings, toggleTheme, replaceSettings } = useTheme();
  const { toasts, pushToast, dismissToast } = useToast();

  const {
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
    clearAuthError,
  } = useAuth();

  const isSuspended = account?.status === 'suspended';
  const activeUid = account?.uid ?? null;

  const masterProfile = useMasterProfile(activeUid, isSuspended);
  const versionHistory = useVersionHistory(activeUid, isSuspended);

  const [workspace, setWorkspace] = useState<ActiveWorkspaceState>(EMPTY_WORKSPACE);

  // Reset active studio workspace whenever signed-in user changes
  useEffect(() => {
    setWorkspace(EMPTY_WORKSPACE);
    setActivePage('dashboard');
  }, [activeUid]);

  useEffect(() => {
    if (!workspace.hasUnsavedEdits) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [workspace.hasUnsavedEdits]);

  const entitlements = getEntitlements(versionHistory.versions.length);

  // Guard admin page navigation if role is revoked live
  useEffect(() => {
    if (activePage === 'admin' && !entitlements.canAccessAdminConsole) {
      setActivePage('dashboard');
    }
  }, [activePage, entitlements.canAccessAdminConsole]);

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
      setActivePage('studio');
      pushToast(`Reopened "${version.targetRole}"`, {
        description: 'Restored exact saved snapshot and historical source facts.',
        tone: 'neutral',
      });
    },
    [pushToast]
  );

  const handleResetAllData = useCallback(() => {
    resetAllStoredData();
    masterProfile.commitProfile(null);
    masterProfile.clearStorageWarning();
    versionHistory.commitVersions([]);
    versionHistory.clearStorageWarning();
    setWorkspace(EMPTY_WORKSPACE);
  }, [masterProfile, versionHistory]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
        <div className="flex items-center gap-2.5 text-sm text-[#52525B] dark:text-[#A1A1AA]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Verifying session and permissions…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !account) {
    return (
      <AuthGate
        signingIn={signingIn}
        authError={authError}
        onSignIn={() => void signInWithGoogle()}
        onDismissError={clearAuthError}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
      <TopNav
        activePage={activePage}
        onNavigate={setActivePage}
        profileStats={masterProfile.stats}
        theme={theme}
        onToggleTheme={toggleTheme}
        account={account}
        entitlements={entitlements}
        onSignOut={() => void signOutUser()}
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
        {activePage === 'dashboard' && (
          <Dashboard
            profile={masterProfile.profile}
            profileStats={masterProfile.stats}
            versions={versionHistory.versions}
            averageVerificationScore={versionHistory.averageVerificationScore}
            latestActivityDate={versionHistory.latestActivityDate}
            userName={account.displayName}
            entitlements={entitlements}
            onNavigate={setActivePage}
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
            onGoToStudio={() => setActivePage('studio')}
            onGoToPlans={() => setActivePage('plans')}
            entitlements={entitlements}
            onRecordAiUsage={recordAiUsage}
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
            onGoToProfile={() => setActivePage('profile')}
            onGoToPlans={() => setActivePage('plans')}
            entitlements={entitlements}
            onRecordAiUsage={recordAiUsage}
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
            onGoToStudio={() => setActivePage('studio')}
            onGoToPlans={() => setActivePage('plans')}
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
              entitlements.canAccessAdminConsole ? () => setActivePage('admin') : undefined
            }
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
      </main>

      <SiteFooter variant="compact" />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
