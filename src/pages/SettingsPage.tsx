import React, { useRef, useState } from 'react';
import {
  Download,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/shared/Modal';
import { Button, Card, Textarea } from '../components/shared/ui';
import { exportApplicationBackup } from '../services/exportService';
import {
  buildBackupPayload,
  parseAndValidateBackupJson,
} from '../services/storageService';
import type {
  ApplicationSettings,
  ThemePreference,
  VersionSnapshot,
} from '../types/history';
import type { MasterProfile } from '../types/profile';
import type { EffectiveEntitlements, UserAccountRecord } from '../types/rbac';

const ToggleRow: React.FC<{
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ id, label, description, checked, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
    <label htmlFor={id} className="space-y-0.5 cursor-pointer">
      <p className="text-sm font-medium text-[#09090B] dark:text-[#FAFAFA]">{label}</p>
      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">{description}</p>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 ${
        checked
          ? 'bg-[#09090B] border-[#09090B] dark:bg-[#FAFAFA] dark:border-[#FAFAFA]'
          : 'bg-[#E4E4E7] border-[#D4D4D8] dark:bg-[#27272A] dark:border-[#3F3F46]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
          checked
            ? 'translate-x-5 bg-white dark:bg-[#09090B]'
            : 'translate-x-1 bg-white dark:bg-zinc-400'
        }`}
      />
    </button>
  </div>
);

export const SettingsPage: React.FC<{
  account: UserAccountRecord;
  entitlements: EffectiveEntitlements;
  profile: MasterProfile | null;
  versions: VersionSnapshot[];
  settings: ApplicationSettings;
  onSetTheme: (theme: ThemePreference) => void;
  onUpdateSettings: (patch: Partial<ApplicationSettings>) => void;
  onResetSettings: () => void;
  onRestoreBackup: (restored: {
    profile: MasterProfile | null;
    versions: VersionSnapshot[];
    settings: ApplicationSettings;
  }) => void;
  onResetAllData: () => void;
  onSignOut: () => void;
  onNotify: (
    title: string,
    opts?: { description?: string; tone?: 'neutral' | 'success' | 'warning' | 'error' }
  ) => void;
}> = ({
  account,
  entitlements,
  profile,
  versions,
  settings,
  onSetTheme,
  onUpdateSettings,
  onResetSettings,
  onRestoreBackup,
  onResetAllData,
  onSignOut,
  onNotify,
}) => {
  const [directiveDraft, setDirectiveDraft] = useState(settings.defaultFocusDirective ?? '');
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const isSuspended = account.status === 'suspended';
  const directiveDirty = directiveDraft.trim() !== (settings.defaultFocusDirective ?? '').trim();

  const handleSaveDirective = () => {
    const cleaned = directiveDraft.trim().slice(0, 240);
    setDirectiveDraft(cleaned);
    onUpdateSettings({ defaultFocusDirective: cleaned });
    onNotify('Tailoring preference saved', {
      description: cleaned
        ? 'Your default focus directive will pre-fill new tailoring sessions.'
        : 'Default focus directive cleared.',
      tone: 'success',
    });
  };

  const handleExportBackup = () => {
    const payload = buildBackupPayload(profile, versions, settings);
    const filename = exportApplicationBackup(payload);
    onNotify('Workspace backup exported', {
      description: `Downloaded ${filename} with your Master Profile, saved versions, and preferences.`,
      tone: 'success',
    });
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isSuspended) {
      onNotify('Account suspended', {
        description: 'Importing a backup is disabled while your account is suspended.',
        tone: 'warning',
      });
      if (importInputRef.current) importInputRef.current.value = '';
      return;
    }

    try {
      const text = await file.text();
      const restored = parseAndValidateBackupJson(text);
      const isAdmin = entitlements.role === 'admin';
      const maxVersions = entitlements.maxSavedVersions;
      let restoredVersions = restored.versions;
      let truncatedCount = 0;

      if (!isAdmin && restoredVersions.length > maxVersions) {
        truncatedCount = restoredVersions.length - maxVersions;
        restoredVersions = restoredVersions.slice(0, maxVersions);
      }

      onRestoreBackup({
        ...restored,
        versions: restoredVersions,
      });
      setDirectiveDraft(restored.settings.defaultFocusDirective ?? '');
      onNotify('Workspace backup restored', {
        description:
          truncatedCount > 0
            ? `Restored profile and ${restoredVersions.length} version(s). ${truncatedCount} extra version(s) exceeded your ${entitlements.activePlan.name} limit.`
            : restored.warnings.length > 0
              ? restored.warnings.join(' ')
              : `Restored profile and ${restoredVersions.length} saved version(s).`,
        tone: truncatedCount > 0 || restored.warnings.length > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      onNotify('Backup import failed', {
        description: err instanceof Error ? err.message : 'Invalid backup file.',
        tone: 'error',
      });
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            Settings
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Customize appearance, tailoring workflow defaults, and manage your workspace backups.
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onResetSettings();
            setDirectiveDraft('');
            onNotify('Preferences reset to defaults', {
              description: 'Appearance and workflow preferences were restored to standard values.',
              tone: 'neutral',
            });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset Preferences
        </Button>
      </div>

      {/* Section 1: Appearance & Motion */}
      <Card padding="lg" className="space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            Appearance & Motion
          </h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Choose how Gen1Resume looks and feels on this device.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'light' as ThemePreference,
                title: 'Light',
                subtitle: 'Crisp studio paper with high-contrast dark ink.',
                icon: Sun,
                previewBg: 'bg-[#F9F8F4] border-[#E4E4E7]',
                previewBar: 'bg-white border-[#E4E4E7]',
                previewInk: 'bg-[#09090B]',
                previewMuted: 'bg-[#D4D4D8]',
              },
              {
                id: 'dark' as ThemePreference,
                title: 'Dark',
                subtitle: 'Low-glare obsidian workspace for focused evening editing.',
                icon: Moon,
                previewBg: 'bg-[#09090B] border-[#27272A]',
                previewBar: 'bg-[#121214] border-[#27272A]',
                previewInk: 'bg-[#FAFAFA]',
                previewMuted: 'bg-[#3F3F46]',
              },
            ] as const
          ).map((option) => {
            const Icon = option.icon;
            const active = settings.theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSetTheme(option.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                  active
                    ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#FAFAFA] dark:bg-[#18181B]'
                    : 'border-[#E4E4E7] dark:border-[#27272A] hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className={`rounded-lg border p-2.5 mb-3 space-y-2 ${option.previewBg}`}>
                  <div className={`h-3 rounded border flex items-center gap-1 px-1.5 ${option.previewBar}`}>
                    <span className={`w-6 h-1 rounded-full ${option.previewInk}`} />
                    <span className={`w-3 h-1 rounded-full ml-auto ${option.previewMuted}`} />
                  </div>
                  <div className="space-y-1.5 px-1">
                    <div className={`h-1.5 w-2/3 rounded-full ${option.previewInk}`} />
                    <div className={`h-1.5 w-full rounded-full ${option.previewMuted}`} />
                    <div className={`h-1.5 w-4/5 rounded-full ${option.previewMuted}`} />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#09090B] dark:text-[#FAFAFA]">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {option.title}
                  </span>
                  <span className="text-[11px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {active ? 'Active' : 'Select'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">{option.subtitle}</p>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <ToggleRow
            id="setting-reduce-motion"
            label="Reduce page transitions & animations"
            description="Switch between workspace pages immediately without sliding transitions."
            checked={Boolean(settings.reduceMotion)}
            onChange={(checked) => onUpdateSettings({ reduceMotion: checked })}
          />
        </div>
      </Card>

      {/* Section 2: Tailoring Studio Defaults */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Tailoring Studio Workflow
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Control how new tailored resumes are saved and safeguarded while you edit.
            </p>
          </div>
          <SlidersHorizontal className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
        </div>

        <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
          <ToggleRow
            id="setting-auto-save"
            label="Auto-save tailored resumes to Version History"
            description="Automatically store each newly generated resume in your private cloud history when capacity allows."
            checked={settings.autoSaveVersions !== false}
            onChange={(checked) => onUpdateSettings({ autoSaveVersions: checked })}
          />

          <ToggleRow
            id="setting-unsaved-warn"
            label="Warn before closing unsaved studio edits"
            description="Prompt for confirmation before leaving the browser tab when you have unsaved edits in Tailoring Studio."
            checked={settings.warnOnUnsavedLeave !== false}
            onChange={(checked) => onUpdateSettings({ warnOnUnsavedLeave: checked })}
          />
        </div>

        <div className="pt-4 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-3">
          <Textarea
            label="Default Focus Directive (Optional)"
            rows={2}
            maxLength={240}
            value={directiveDraft}
            onChange={(e) => setDirectiveDraft(e.target.value)}
            placeholder="e.g. Keep bullets concise and highlight measurable customer outcomes first."
            helperText="Pre-fills the optional focus note when you start a fresh tailoring session."
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
              {directiveDraft.length} / 240 characters
            </span>
            <Button
              size="sm"
              variant={directiveDirty ? 'primary' : 'secondary'}
              disabled={!directiveDirty}
              onClick={handleSaveDirective}
            >
              Save Default Directive
            </Button>
          </div>
        </div>
      </Card>

      {/* Section 3: Privacy & Data Portability */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              Privacy, Backups & Data Control
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Your career vault and tailored resumes are stored privately under your verified Google
              account ({account.email}). Private phone numbers and emails are excluded from AI
              tailoring prompts.
            </p>
          </div>
          <ShieldCheck className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="sm" variant="secondary" onClick={handleExportBackup}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Full Backup (.json)
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={isSuspended}
            onClick={() => importInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import Backup (.json)
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportBackup(e)}
            className="hidden"
          />
        </div>
      </Card>

      {/* Section 4: Session & Workspace Reset */}
      <Card padding="lg" className="space-y-4 border-[#FECACA]/80 dark:border-red-900/50">
        <div>
          <h2 className="text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            Session & Workspace Data
          </h2>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Sign out of this browser or erase all saved resume data from your workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <Button size="sm" variant="secondary" onClick={onSignOut}>
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </Button>

          <Button
            size="sm"
            variant="danger"
            disabled={isSuspended}
            onClick={() => setResetDialogOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Workspace Data
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        onConfirm={() => {
          onResetAllData();
          setDirectiveDraft('');
          onNotify('Workspace data cleared', {
            description: 'Your Master Profile, Version History, and preferences have been reset.',
            tone: 'neutral',
          });
        }}
        title="Reset all workspace data?"
        description="This permanently clears your Master Profile Vault, all saved tailored resume versions, and local preferences. Export a backup first if you want a copy."
        confirmLabel="Reset Workspace"
        destructive
      />
    </div>
  );
};
