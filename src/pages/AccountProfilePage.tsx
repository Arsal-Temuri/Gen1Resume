import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  FileText,
  Globe,
  Mail,
  MapPin,
  Save,
  Settings,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import type { AppPage } from '../components/navigation/TopNav';
import { Button, Card, Input, ProgressBar } from '../components/shared/ui';
import type { ProfileStats } from '../hooks/useMasterProfile';
import type { VersionSnapshot } from '../types/history';
import type { MasterProfile } from '../types/profile';
import type {
  EffectiveEntitlements,
  UsageEventRecord,
  UserAccountRecord,
} from '../types/rbac';
import { formatFriendlyCloudError } from '../utils/authErrors';
import { PLAN_LABELS, ROLE_LABELS } from '../utils/rbac';
import { formatShortDate } from '../utils/textUtils';

function formatMemberSince(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export const AccountProfilePage: React.FC<{
  account: UserAccountRecord;
  entitlements: EffectiveEntitlements;
  profile: MasterProfile | null;
  profileStats: ProfileStats;
  versions: VersionSnapshot[];
  usageEvents: UsageEventRecord[];
  averageVerificationScore: number | null;
  onUpdateDisplayName: (displayName: string) => Promise<void>;
  onNavigate: (page: AppPage) => void;
  onNotify: (
    title: string,
    opts?: { description?: string; tone?: 'neutral' | 'success' | 'warning' | 'error' }
  ) => void;
}> = ({
  account,
  entitlements,
  profile,
  profileStats,
  versions,
  usageEvents,
  averageVerificationScore,
  onUpdateDisplayName,
  onNavigate,
  onNotify,
}) => {
  const [displayNameDraft, setDisplayNameDraft] = useState(account.displayName);
  const [saving, setSaving] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setDisplayNameDraft(account.displayName);
  }, [account.displayName]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [account.photoURL]);

  const isSuspended = account.status === 'suspended';
  const trimmedDraft = displayNameDraft.trim();
  const isDirty = trimmedDraft !== account.displayName.trim();

  const initials = (account.displayName || account.email || 'U')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      onNotify('Account suspended', {
        description: 'Profile updates are disabled while your account is suspended.',
        tone: 'warning',
      });
      return;
    }
    if (!trimmedDraft) {
      onNotify('Display name required', {
        description: 'Please enter a display name before saving.',
        tone: 'warning',
      });
      return;
    }
    if (!isDirty) return;

    setSaving(true);
    try {
      await onUpdateDisplayName(trimmedDraft);
      onNotify('Profile updated', {
        description: 'Your display name has been synced across your workspace.',
        tone: 'success',
      });
    } catch (err) {
      onNotify('Could not update profile', {
        description: formatFriendlyCloudError(
          err,
          'Could not save your display name right now. Please try again.'
        ),
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const recentActivity = usageEvents.slice(0, 5);
  const header = profile?.header;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            Account Profile
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Manage your personal account details, workspace readiness, and recent tailoring activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigate('settings')}>
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            Workspace Settings
          </Button>
          <Button variant="primary" size="sm" onClick={() => onNavigate('profile')}>
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            Master Profile Vault
          </Button>
        </div>
      </div>

      {/* Identity Overview + Display Name Form */}
      <Card padding="lg" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-[#E4E4E7] dark:border-[#27272A]">
          <div className="flex items-center gap-4 min-w-0">
            {account.photoURL && !avatarFailed ? (
              <img
                src={account.photoURL}
                alt={account.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-16 h-16 rounded-full object-cover border border-[#E4E4E7] dark:border-[#27272A] shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-full bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] text-lg font-display font-semibold flex items-center justify-center shrink-0"
              >
                {initials}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA] truncate">
                {account.displayName || 'Gen1Resume Member'}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                <span className="truncate">{account.email}</span>
                <span aria-hidden="true">·</span>
                <span>Google verified</span>
                <span aria-hidden="true">·</span>
                <span>Joined {formatMemberSince(account.createdAt)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  {entitlements.activePlan.name} plan
                </span>
                <span aria-hidden="true">·</span>
                <span>{ROLE_LABELS[account.role]}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    account.status === 'active'
                      ? 'text-[#059669] dark:text-emerald-400 font-medium'
                      : 'text-[#DC2626] dark:text-red-400 font-medium'
                  }
                >
                  {account.status === 'active' ? 'Active' : 'Suspended'}
                </span>
              </div>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('plans')}
            className="self-start sm:self-center shrink-0"
          >
            <span>View Plan & Usage</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSaveName(e)} className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Input
            label="Display Name"
            value={displayNameDraft}
            maxLength={120}
            disabled={isSuspended || saving}
            onChange={(e) => setDisplayNameDraft(e.target.value)}
            placeholder="Your full name"
            helperText="Shown on your workspace greeting and account menu."
          />

          <Input
            label="Sign-in Email"
            value={account.email}
            disabled
            helperText="Managed through your verified Google account."
          />

          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
              Account ID:{' '}
              <span className="font-mono text-[#52525B] dark:text-zinc-300">
                {account.uid.slice(0, 12)}…
              </span>
            </p>
            <div className="flex items-center gap-2">
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => setDisplayNameDraft(account.displayName)}
                >
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!isDirty || !trimmedDraft || isSuspended || saving}
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Workspace Snapshot KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card padding="md" className="space-y-2">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Profile Readiness</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {profileStats.completionPercent}%
          </p>
          <ProgressBar percent={profileStats.completionPercent} label="Master profile readiness" />
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            {profileStats.approvedFacts} approved fact{profileStats.approvedFacts === 1 ? '' : 's'}
          </p>
        </Card>

        <Card padding="md" className="space-y-2">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            Monthly Resumes ({entitlements.usagePeriodKey})
          </p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {entitlements.effectiveUsage}
            <span className="text-sm font-normal text-[#71717A] dark:text-[#A1A1AA]">
              {' '}
              / {entitlements.effectiveLimit}
            </span>
          </p>
          <ProgressBar percent={entitlements.quotaPercent} label="Monthly tailored resume usage" />
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            {entitlements.remainingQuota} remaining this month
          </p>
        </Card>

        <Card padding="md" className="space-y-2">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Saved Cloud Versions</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {versions.length}
            <span className="text-sm font-normal text-[#71717A] dark:text-[#A1A1AA]">
              {' '}
              / {entitlements.maxSavedVersions}
            </span>
          </p>
          <ProgressBar
            percent={Math.min(
              100,
              Math.round((versions.length / Math.max(1, entitlements.maxSavedVersions)) * 100)
            )}
            label="Saved resume versions"
          />
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            Private cloud vault history
          </p>
        </Card>

        <Card padding="md" className="space-y-2">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Average Claim Accuracy</p>
          <p className="font-display text-2xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {averageVerificationScore !== null ? `${averageVerificationScore}%` : '—'}
          </p>
          <ProgressBar
            percent={averageVerificationScore ?? 0}
            label="Average claim accuracy"
          />
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            {averageVerificationScore !== null
              ? 'Verified against your real facts'
              : 'Tailor a resume to view score'}
          </p>
        </Card>
      </div>

      {/* Resume Contact Identity & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card padding="md" className="lg:col-span-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Resume Contact Header
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                  Printed at the top of your exported one-page PDFs.
                </p>
              </div>
              <User className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
            </div>

            {header && (header.fullName || header.email || header.location) ? (
              <dl className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#71717A] dark:text-[#A1A1AA]">Full Name</dt>
                  <dd className="font-medium text-[#09090B] dark:text-[#FAFAFA] text-right truncate">
                    {header.fullName || '—'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#71717A] dark:text-[#A1A1AA]">Headline</dt>
                  <dd className="text-[#09090B] dark:text-[#FAFAFA] text-right truncate">
                    {header.professionalTitle || '—'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-[#71717A] dark:text-[#A1A1AA]">
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    Resume Email
                  </dt>
                  <dd className="text-[#09090B] dark:text-[#FAFAFA] text-right truncate">
                    {header.email || '—'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-[#71717A] dark:text-[#A1A1AA]">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    Location
                  </dt>
                  <dd className="text-[#09090B] dark:text-[#FAFAFA] text-right truncate">
                    {header.location || '—'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-[#71717A] dark:text-[#A1A1AA]">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    Links
                  </dt>
                  <dd className="text-[#09090B] dark:text-[#FAFAFA] text-right truncate">
                    {[
                      header.linkedinUrl && 'LinkedIn',
                      header.githubUrl && 'GitHub',
                      header.portfolioUrl && 'Portfolio',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'None added'}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="py-6 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] border border-dashed border-[#E4E4E7] dark:border-[#27272A] rounded-lg space-y-2">
                <p>No resume contact details saved yet.</p>
                <p>Add your background in Master Profile to populate your resume header.</p>
              </div>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={() => onNavigate('profile')} className="w-full">
            Edit Career & Contact Details
          </Button>
        </Card>

        <Card padding="md" className="lg:col-span-7 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Recent Tailoring Activity
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                  Your latest resume generations recorded on this account.
                </p>
              </div>
              <Sparkles className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] border border-dashed border-[#E4E4E7] dark:border-[#27272A] rounded-lg space-y-3">
                <p>You haven&apos;t tailored a resume yet.</p>
                <Button size="sm" variant="primary" onClick={() => onNavigate('studio')}>
                  Open Tailoring Studio
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {recentActivity.map((evt) => (
                  <li
                    key={evt.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#09090B] dark:text-[#FAFAFA] truncate">
                        {evt.targetLabel || 'Tailored Resume'}
                      </p>
                      <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                        {PLAN_LABELS[evt.planSnapshot]} · {evt.periodKey}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {formatShortDate(evt.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] text-xs text-[#52525B] dark:text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
              <span>Private cloud vault secured by Google Sign-In</span>
            </span>
            {entitlements.canAccessAdminConsole && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-1 font-medium text-[#09090B] dark:text-[#FAFAFA] hover:underline cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Open Admin Console
              </button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
