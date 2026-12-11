import React from 'react';
import {
  Check,
  Clock,
  Lock,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  UsageEventRecord,
  UserAccountRecord,
} from '../types/rbac';
import { PAID_PLANS_AVAILABLE, PLAN_LABELS, PLAN_TIER_ORDER, ROLE_LABELS } from '../utils/rbac';
import { Button, Card, ProgressBar } from '../components/shared/ui';

function formatEventDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const PlansBillingPage: React.FC<{
  account: UserAccountRecord;
  entitlements: EffectiveEntitlements;
  planConfigs: Record<PlanTier, PlanConfigRecord>;
  usageEvents: UsageEventRecord[];
  savedVersionsCount: number;
  onNavigateToAdmin?: () => void;
}> = ({
  account,
  entitlements,
  planConfigs,
  usageEvents,
  savedVersionsCount,
  onNavigateToAdmin,
}) => {
  const versionUsagePercent = Math.min(
    100,
    Math.round((savedVersionsCount / Math.max(1, entitlements.maxSavedVersions)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Plans, Quotas & Entitlements</h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Track your monthly tailored resume allowance, active subscription tier, and role permissions.
          </p>
        </div>
        {entitlements.canAccessAdminConsole && onNavigateToAdmin && (
          <Button variant="secondary" size="sm" onClick={onNavigateToAdmin}>
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            Manage Plans & Users in Admin Console
          </Button>
        )}
      </div>

      {/* Account Entitlements Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
              Active Plan & Role
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#18181B]">
              {ROLE_LABELS[account.role]}
            </span>
          </div>
          <div>
            <p className="text-xl font-semibold tracking-tight">
              {entitlements.activePlan.name}
            </p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              ${entitlements.activePlan.monthlyPriceUsd}/mo · Status:{' '}
              <span
                className={
                  account.status === 'active'
                    ? 'text-[#059669] dark:text-emerald-400 font-medium'
                    : 'text-[#DC2626] dark:text-red-400 font-medium'
                }
              >
                {account.status === 'active' ? 'Active' : 'Suspended'}
              </span>
            </p>
          </div>
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] truncate">
            Signed in as {account.email}
          </p>
        </Card>

        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
              Monthly Tailored Resumes ({entitlements.usagePeriodKey})
            </span>
            <Zap className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-xl font-semibold font-mono tabular-nums">
              {entitlements.effectiveUsage}{' '}
              <span className="text-sm font-normal text-[#71717A] dark:text-[#A1A1AA]">
                / {entitlements.effectiveLimit}
              </span>
            </p>
            <span className="text-xs text-[#52525B] dark:text-[#A1A1AA] font-mono tabular-nums">
              {entitlements.remainingQuota} left
            </span>
          </div>
          <ProgressBar
            percent={entitlements.quotaPercent}
            label="Monthly tailored resume usage"
          />
          {account.monthlyQuotaOverride > 0 && (
            <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              Custom admin quota override active ({account.monthlyQuotaOverride} resumes/mo).
            </p>
          )}
        </Card>

        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
              Cloud Saved Resume Versions
            </span>
            <Sparkles className="w-4 h-4 text-[#52525B] dark:text-[#A1A1AA]" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-xl font-semibold font-mono tabular-nums">
              {savedVersionsCount}{' '}
              <span className="text-sm font-normal text-[#71717A] dark:text-[#A1A1AA]">
                / {entitlements.maxSavedVersions}
              </span>
            </p>
            <span className="text-xs text-[#52525B] dark:text-[#A1A1AA] font-mono tabular-nums">
              {versionUsagePercent}%
            </span>
          </div>
          <ProgressBar percent={versionUsagePercent} label="Saved versions capacity" />
          <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
            Stored privately in Firestore under your verified user vault.
          </p>
        </Card>
      </div>

      {/* Monetization-Ready Plan Comparison Grid */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Subscription Tiers</h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {PAID_PLANS_AVAILABLE
                ? 'Compare monthly tailored resume allowances and workspace features across plans.'
                : 'All accounts are currently on the Starter plan. Pro and Enterprise plans are listed below and will be available soon.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLAN_TIER_ORDER.map((planId) => {
            const cfg = planConfigs[planId];
            const isCurrent = entitlements.plan === planId;
            const isLockedForLaunch = !PAID_PLANS_AVAILABLE && planId !== 'free';
            return (
              <Card
                key={planId}
                padding="md"
                className={`flex flex-col justify-between space-y-5 ${
                  isCurrent
                    ? 'border-[#09090B] dark:border-[#FAFAFA] ring-1 ring-[#09090B]/10 dark:ring-[#FAFAFA]/15'
                    : ''
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold">{cfg.name}</h3>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                        {cfg.tagline}
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] shrink-0">
                        Current
                      </span>
                    ) : isLockedForLaunch ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                        Coming Soon
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-semibold font-mono tabular-nums">
                      ${cfg.monthlyPriceUsd}
                    </span>
                    <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">/ month</span>
                  </div>

                  <ul className="space-y-2.5 text-xs border-t border-[#E4E4E7] dark:border-[#27272A] pt-4">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="font-mono tabular-nums">{cfg.monthlyAiLimit}</strong>{' '}
                        tailored resumes / month (free profile imports &amp; claim re-checks)
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      <span>
                        Up to <strong className="font-mono tabular-nums">{cfg.maxSavedVersions}</strong>{' '}
                        cloud-saved tailored versions
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      <span>1-page ATS PDF & plain-text export</span>
                    </li>
                    <li className="flex items-center gap-2">
                      {cfg.allowDocxExport ? (
                        <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#71717A] shrink-0" aria-hidden="true" />
                      )}
                      <span
                        className={
                          cfg.allowDocxExport ? '' : 'text-[#71717A] dark:text-[#A1A1AA] line-through'
                        }
                      >
                        Editable Word (.docx) export
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {cfg.allowVersionCompare ? (
                        <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#71717A] shrink-0" aria-hidden="true" />
                      )}
                      <span
                        className={
                          cfg.allowVersionCompare
                            ? ''
                            : 'text-[#71717A] dark:text-[#A1A1AA] line-through'
                        }
                      >
                        Side-by-side version comparison
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {cfg.allowPriorityTailoring ? (
                        <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#71717A] shrink-0" aria-hidden="true" />
                      )}
                      <span
                        className={
                          cfg.allowPriorityTailoring
                            ? ''
                            : 'text-[#71717A] dark:text-[#A1A1AA] line-through'
                        }
                      >
                        Custom tailoring directives & priority capacity
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="pt-2">
                  {isCurrent ? (
                    <Button variant="secondary" size="sm" disabled className="w-full">
                      Active Plan
                    </Button>
                  ) : isLockedForLaunch ? (
                    <Button variant="secondary" size="sm" disabled className="w-full">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      Coming Soon
                    </Button>
                  ) : entitlements.canAccessAdminConsole && onNavigateToAdmin ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={onNavigateToAdmin}
                      className="w-full"
                    >
                      Assign in Admin Console
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" disabled className="w-full">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      Coming Soon
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Metered Tailored Resume History */}
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Recent Tailored Resume Usage</h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Server-metered ledger of tailored resumes generated on your account.
            </p>
          </div>
          <span className="font-mono text-xs text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
            {usageEvents.length} total event{usageEvents.length === 1 ? '' : 's'}
          </span>
        </div>

        {usageEvents.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] border border-dashed border-[#E4E4E7] dark:border-[#27272A] rounded-lg">
            No tailored resumes metered yet. Tailor a resume in Tailoring Studio to see usage events
            here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] text-[#71717A] dark:text-[#A1A1AA]">
                  <th className="py-2 pr-4 font-medium">Action</th>
                  <th className="py-2 pr-4 font-medium">Target</th>
                  <th className="py-2 pr-4 font-medium">Plan Snapshot</th>
                  <th className="py-2 pr-4 font-medium">Period</th>
                  <th className="py-2 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {usageEvents.slice(0, 25).map((evt) => (
                  <tr key={evt.id}>
                    <td className="py-2.5 pr-4 font-mono uppercase text-[11px] font-medium">
                      {evt.action}
                    </td>
                    <td className="py-2.5 pr-4 text-[#09090B] dark:text-[#FAFAFA] max-w-[260px] truncate">
                      {evt.targetLabel || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-[#52525B] dark:text-[#A1A1AA]">
                      {PLAN_LABELS[evt.planSnapshot]}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-[#52525B] dark:text-[#A1A1AA]">
                      {evt.periodKey}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {formatEventDate(evt.createdAt)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
