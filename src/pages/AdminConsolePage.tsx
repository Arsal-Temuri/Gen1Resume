import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  History,
  Lock,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Users,
} from 'lucide-react';
import {
  adminMutateUserAccount,
  adminSavePlanConfig,
  subscribeAllUsers,
  subscribeRbacAuditLogs,
} from '../services/firestoreService';
import type {
  AccountStatus,
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  RbacAuditLogRecord,
  UserAccountRecord,
  UserRole,
} from '../types/rbac';
import {
  getCurrentUsagePeriodKey,
  getEffectiveMonthlyLimit,
  getEffectiveMonthlyUsage,
  getTargetMutationPermissions,
  PLAN_TIER_ORDER,
  ROLE_LABELS,
} from '../utils/rbac';
import { formatFriendlyCloudError } from '../utils/authErrors';
import { Button, Card, Input, SegmentedControl } from '../components/shared/ui';

type AdminTab = 'users' | 'plans' | 'audit';

interface UserDraft {
  role: UserRole;
  plan: PlanTier;
  status: AccountStatus;
  monthlyQuotaOverride: string;
}

export const AdminConsolePage: React.FC<{
  actor: UserAccountRecord;
  entitlements: EffectiveEntitlements;
  planConfigs: Record<PlanTier, PlanConfigRecord>;
  onNotify: (
    title: string,
    opts?: { description?: string; tone?: 'neutral' | 'success' | 'warning' | 'error' }
  ) => void;
}> = ({ actor, entitlements, planConfigs, onNotify }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserAccountRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<RbacAuditLogRecord[]>([]);
  const [loadingError, setLoadingError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [planFilter, setPlanFilter] = useState<'all' | PlanTier>('all');

  // Inline edits per user UID
  const [drafts, setDrafts] = useState<Record<string, UserDraft>>({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Plan editor drafts (preserve unsaved inline edits across live Firestore snapshots)
  const [planDrafts, setPlanDrafts] = useState<Record<PlanTier, PlanConfigRecord>>(planConfigs);
  const dirtyPlanIdsRef = useRef<Set<PlanTier>>(new Set());
  const [savingPlanId, setSavingPlanId] = useState<PlanTier | null>(null);

  const updatePlanDraft = (
    planId: PlanTier,
    updater: (current: PlanConfigRecord) => PlanConfigRecord
  ) => {
    dirtyPlanIdsRef.current.add(planId);
    setPlanDrafts((prev) => ({
      ...prev,
      [planId]: updater(prev[planId]),
    }));
  };

  useEffect(() => {
    setPlanDrafts((prev) => ({
      free: dirtyPlanIdsRef.current.has('free') ? prev.free : planConfigs.free,
      pro: dirtyPlanIdsRef.current.has('pro') ? prev.pro : planConfigs.pro,
      enterprise: dirtyPlanIdsRef.current.has('enterprise') ? prev.enterprise : planConfigs.enterprise,
    }));
  }, [planConfigs]);

  useEffect(() => {
    if (!entitlements.canAccessAdminConsole) return;
    setLoadingError(null);

    const unsubUsers = subscribeAllUsers(
      (list) => setUsers(list),
      (err) =>
        setLoadingError(
          formatFriendlyCloudError(err, 'Could not load user accounts right now. Please refresh.')
        )
    );
    const unsubLogs = subscribeRbacAuditLogs(
      (logs) => setAuditLogs(logs),
      (err) =>
        setLoadingError(
          formatFriendlyCloudError(err, 'Could not load audit logs right now. Please refresh.')
        )
    );

    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, [entitlements.canAccessAdminConsole]);

  const currentPeriodKey = getCurrentUsagePeriodKey();

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (q) {
        const hay = `${u.email} ${u.displayName} ${u.uid}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, planFilter]);

  const summaryStats = useMemo(() => {
    const active = users.filter((u) => u.status === 'active').length;
    const paid = users.filter((u) => u.plan === 'pro' || u.plan === 'enterprise').length;
    const monthlyAiOps = users.reduce(
      (sum, u) => sum + getEffectiveMonthlyUsage(u, currentPeriodKey),
      0
    );
    const estimatedMrr = users.reduce((sum, u) => {
      if (u.status !== 'active') return sum;
      return sum + (planConfigs[u.plan]?.monthlyPriceUsd ?? 0);
    }, 0);
    return { total: users.length, active, paid, monthlyAiOps, estimatedMrr };
  }, [users, currentPeriodKey, planConfigs]);

  if (!entitlements.canAccessAdminConsole) {
    return (
      <Card padding="lg" className="max-w-lg mx-auto text-center space-y-3 my-12">
        <Lock className="w-6 h-6 mx-auto text-[#71717A]" aria-hidden="true" />
        <h1 className="text-base font-semibold">Administrator Access Required</h1>
        <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
          Your current role ({ROLE_LABELS[actor.role]}) does not have permission to view the RBAC &
          Monetization Console.
        </p>
      </Card>
    );
  }

  const getDraftForUser = (u: UserAccountRecord): UserDraft =>
    drafts[u.uid] ?? {
      role: u.role,
      plan: u.plan,
      status: u.status,
      monthlyQuotaOverride: String(u.monthlyQuotaOverride || 0),
    };

  const patchDraft = (u: UserAccountRecord, patch: Partial<UserDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [u.uid]: {
        ...getDraftForUser(u),
        ...patch,
      },
    }));
  };

  const handleSaveUser = async (target: UserAccountRecord, resetUsage = false) => {
    const draft = getDraftForUser(target);
    const perms = getTargetMutationPermissions(actor.role, actor.uid, target);
    const parsedOverride = Math.max(
      0,
      Math.min(100000, Number.parseInt(draft.monthlyQuotaOverride || '0', 10) || 0)
    );

    setSavingUserId(target.uid);
    try {
      await adminMutateUserAccount({
        actor,
        target,
        nextRole: perms.canChangeRole ? draft.role : undefined,
        nextPlan: perms.canChangePlan ? draft.plan : undefined,
        nextStatus: perms.canChangeStatus ? draft.status : undefined,
        nextQuotaOverride: perms.canOverrideQuota ? parsedOverride : undefined,
        resetUsage: entitlements.canManageUserRoles ? resetUsage : false,
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[target.uid];
        return next;
      });
      onNotify(
        resetUsage ? `Reset monthly usage for ${target.email}` : `Updated ${target.email}`,
        {
          description: 'Permissions synchronized to Firestore and recorded in RBAC Audit Log.',
          tone: 'success',
        }
      );
    } catch (err) {
      onNotify('Could not update user account', {
        description: formatFriendlyCloudError(
          err,
          'You do not have permission to update this account.'
        ),
        tone: 'error',
      });
    } finally {
      setSavingUserId(null);
    }
  };

  const handleSavePlan = async (planId: PlanTier) => {
    if (!entitlements.canManagePlanConfigs) return;
    const draft = planDrafts[planId];
    const trimmedName = draft.name.trim();
    const trimmedTagline = draft.tagline.trim();
    if (!trimmedName || !trimmedTagline) {
      onNotify('Missing required plan details', {
        description: 'Display name and tagline cannot be empty.',
        tone: 'warning',
      });
      return;
    }

    setSavingPlanId(planId);
    try {
      await adminSavePlanConfig({
        actor,
        config: {
          planId: draft.planId,
          name: trimmedName,
          tagline: trimmedTagline,
          monthlyPriceUsd: draft.monthlyPriceUsd,
          monthlyAiLimit: draft.monthlyAiLimit,
          maxSavedVersions: draft.maxSavedVersions,
          allowDocxExport: draft.allowDocxExport,
          allowVersionCompare: draft.allowVersionCompare,
          allowPriorityTailoring: draft.allowPriorityTailoring,
        },
      });
      dirtyPlanIdsRef.current.delete(planId);
      onNotify(`Saved ${trimmedName} plan configuration`, {
        description: 'New limits apply immediately across client UI and server API enforcement.',
        tone: 'success',
      });
    } catch (err) {
      onNotify('Failed to update plan configuration', {
        description: formatFriendlyCloudError(
          err,
          'Could not save plan settings. Please verify your admin permissions.'
        ),
        tone: 'error',
      });
    } finally {
      setSavingPlanId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#71717A] dark:text-[#A1A1AA]">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{ROLE_LABELS[actor.role]} Console</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            RBAC, Accounts & Monetization Control
          </h1>
          <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            Manage user roles, subscription tiers, monthly resume quota overrides, and inspect
            immutable RBAC audit logs.
          </p>
        </div>

        <SegmentedControl<AdminTab>
          ariaLabel="Admin console sections"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'users', label: 'Users & RBAC', count: users.length },
            { value: 'plans', label: 'Plan Tiers', count: 3 },
            { value: 'audit', label: 'Audit Log', count: auditLogs.length },
          ]}
        />
      </div>

      {loadingError && (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] dark:bg-red-950/50 dark:border-red-900/70 p-3 text-xs text-[#DC2626] dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="break-words">{loadingError}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card padding="sm">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Registered Users</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{summaryStats.total}</p>
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            {summaryStats.active} active
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Paid Tier Accounts</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{summaryStats.paid}</p>
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Pro & Enterprise tiers
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
            Tailored Resumes ({currentPeriodKey})
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
            {summaryStats.monthlyAiOps}
          </p>
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Metered across all users
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Plan MRR Potential</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">
            ${summaryStats.estimatedMrr}
          </p>
          <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
            Based on active tier prices
          </p>
        </Card>
      </div>

      {/* TAB 1: USERS & RBAC */}
      {activeTab === 'users' && (
        <Card padding="md" className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by email, name, or UID..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border text-xs bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A] focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                className="h-9 px-2.5 rounded-lg border text-xs bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A]"
              >
                <option value="all">All Roles</option>
                <option value="admin">Admin</option>
                <option value="analyst">Ops Analyst</option>
                <option value="member">Member</option>
              </select>

              <select
                aria-label="Filter by plan"
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value as 'all' | PlanTier)}
                className="h-9 px-2.5 rounded-lg border text-xs bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A]"
              >
                <option value="all">All Plans</option>
                <option value="free">Starter (Free)</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] text-[#71717A] dark:text-[#A1A1AA]">
                  <th className="py-2 pr-3 font-medium">Account</th>
                  <th className="py-2 pr-3 font-medium">RBAC Role</th>
                  <th className="py-2 pr-3 font-medium">Subscription Plan</th>
                  <th className="py-2 pr-3 font-medium">Quota ({currentPeriodKey})</th>
                  <th className="py-2 pr-3 font-medium">Standing</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {filteredUsers.map((u) => {
                  const draft = getDraftForUser(u);
                  const perms = getTargetMutationPermissions(actor.role, actor.uid, u);
                  const used = getEffectiveMonthlyUsage(u, currentPeriodKey);
                  const limit = getEffectiveMonthlyLimit(u, planConfigs[u.plan]);
                  const hasChanges =
                    draft.role !== u.role ||
                    draft.plan !== u.plan ||
                    draft.status !== u.status ||
                    Number.parseInt(draft.monthlyQuotaOverride || '0', 10) !==
                      (u.monthlyQuotaOverride || 0);
                  const isBusy = savingUserId === u.uid;

                  return (
                    <tr key={u.uid} className="align-middle">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                          {u.displayName || 'Unnamed User'}
                        </div>
                        <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                          {u.email}
                        </div>
                        {perms.lockReason && (
                          <div className="text-[10px] text-[#71717A] dark:text-zinc-500 mt-0.5">
                            {perms.lockReason}
                          </div>
                        )}
                      </td>

                      <td className="py-3 pr-3">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={draft.role}
                          disabled={!perms.canChangeRole || isBusy}
                          onChange={(e) => patchDraft(u, { role: e.target.value as UserRole })}
                          className="h-8 px-2 rounded-md border text-xs bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A] disabled:opacity-55"
                        >
                          <option value="member">Member</option>
                          <option value="analyst">Ops Analyst</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>

                      <td className="py-3 pr-3">
                        <select
                          aria-label={`Plan for ${u.email}`}
                          value={draft.plan}
                          disabled={!perms.canChangePlan || isBusy}
                          onChange={(e) => patchDraft(u, { plan: e.target.value as PlanTier })}
                          className="h-8 px-2 rounded-md border text-xs bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A] disabled:opacity-55"
                        >
                          <option value="free">Starter (Free)</option>
                          <option value="pro">Pro</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                      </td>

                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-[11px] whitespace-nowrap">
                            {used}/{limit}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100000}
                            aria-label={`Custom monthly quota override for ${u.email}`}
                            disabled={!perms.canOverrideQuota || isBusy}
                            value={draft.monthlyQuotaOverride}
                            onChange={(e) =>
                              patchDraft(u, { monthlyQuotaOverride: e.target.value })
                            }
                            title="Custom monthly resume quota override (0 = inherit plan default)"
                            className="w-20 h-8 px-2 rounded-md border text-xs font-mono tabular-nums bg-white dark:bg-[#121214] border-[#E4E4E7] dark:border-[#27272A] disabled:opacity-55"
                          />
                        </div>
                      </td>

                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          disabled={!perms.canChangeStatus || isBusy}
                          onClick={() =>
                            patchDraft(u, {
                              status: draft.status === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                            draft.status === 'active'
                              ? 'text-[#059669] bg-[#ECFDF5] border-[#A7F3D0] dark:text-emerald-400 dark:bg-emerald-950/60 dark:border-emerald-800/70'
                              : 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA] dark:text-red-400 dark:bg-red-950/60 dark:border-red-800/70'
                          }`}
                        >
                          {draft.status === 'active' ? (
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Ban className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{draft.status === 'active' ? 'Active' : 'Suspended'}</span>
                        </button>
                      </td>

                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {entitlements.canManageUserRoles && used > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => void handleSaveUser(u, true)}
                              title="Reset monthly resume usage counter to 0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              Reset
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={hasChanges ? 'primary' : 'secondary'}
                            disabled={!hasChanges || isBusy}
                            onClick={() => void handleSaveUser(u, false)}
                          >
                            <Save className="w-3.5 h-3.5" aria-hidden="true" />
                            {isBusy ? 'Saving…' : 'Save'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[#71717A] dark:text-[#A1A1AA]"
                    >
                      <Users className="w-4 h-4 mx-auto mb-1.5" aria-hidden="true" />
                      No user accounts match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 2: PLAN TIERS & QUOTAS */}
      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {PLAN_TIER_ORDER.map((planId) => {
            const draft = planDrafts[planId];
            const isBusy = savingPlanId === planId;
            const readOnly = !entitlements.canManagePlanConfigs;

            return (
              <Card key={planId} padding="md" className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#52525B]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold uppercase tracking-wide font-mono">
                      {planId}
                    </h2>
                  </div>
                  {readOnly && (
                    <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                      Read-only (Admin only)
                    </span>
                  )}
                </div>

                <Input
                  label="Display Name"
                  disabled={readOnly || isBusy}
                  value={draft.name}
                  onChange={(e) =>
                    updatePlanDraft(planId, (cur) => ({ ...cur, name: e.target.value }))
                  }
                />

                <Input
                  label="Tagline"
                  disabled={readOnly || isBusy}
                  value={draft.tagline}
                  onChange={(e) =>
                    updatePlanDraft(planId, (cur) => ({ ...cur, tagline: e.target.value }))
                  }
                />

                <div className="grid grid-cols-3 gap-2">
                  <Input
                    label="USD / mo"
                    type="number"
                    min={0}
                    max={10000}
                    disabled={readOnly || isBusy}
                    value={String(draft.monthlyPriceUsd)}
                    onChange={(e) =>
                      updatePlanDraft(planId, (cur) => ({
                        ...cur,
                        monthlyPriceUsd: Number(e.target.value) || 0,
                      }))
                    }
                  />
                  <Input
                    label="Resumes / mo"
                    type="number"
                    min={1}
                    max={100000}
                    disabled={readOnly || isBusy}
                    value={String(draft.monthlyAiLimit)}
                    onChange={(e) =>
                      updatePlanDraft(planId, (cur) => ({
                        ...cur,
                        monthlyAiLimit: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      }))
                    }
                  />
                  <Input
                    label="Max Versions"
                    type="number"
                    min={1}
                    max={10000}
                    disabled={readOnly || isBusy}
                    value={String(draft.maxSavedVersions)}
                    onChange={(e) =>
                      updatePlanDraft(planId, (cur) => ({
                        ...cur,
                        maxSavedVersions: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      }))
                    }
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                  {(
                    [
                      ['allowDocxExport', 'Allow Word (.docx) export'],
                      ['allowVersionCompare', 'Allow side-by-side version comparison'],
                      ['allowPriorityTailoring', 'Allow custom tailoring directives'],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="text-[#09090B] dark:text-[#FAFAFA]">{label}</span>
                      <input
                        type="checkbox"
                        disabled={readOnly || isBusy}
                        checked={draft[field]}
                        onChange={(e) =>
                          updatePlanDraft(planId, (cur) => ({ ...cur, [field]: e.target.checked }))
                        }
                        className="rounded border-zinc-300"
                      />
                    </label>
                  ))}
                </div>

                {!readOnly && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleSavePlan(planId)}
                    className="w-full"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {isBusy ? 'Saving Tier…' : `Save ${draft.name} Tier`}
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* TAB 3: IMMUTABLE RBAC AUDIT LOG */}
      {activeTab === 'audit' && (
        <Card padding="md" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Immutable RBAC & Billing Audit Trail</h2>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                Append-only compliance ledger enforced by Firestore security rules (updates and
                deletions disabled).
              </p>
            </div>
            <History className="w-4 h-4 text-[#71717A]" aria-hidden="true" />
          </div>

          {auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] border border-dashed border-[#E4E4E7] dark:border-[#27272A] rounded-lg">
              No administrative RBAC or plan configuration changes recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] text-[#71717A] dark:text-[#A1A1AA]">
                    <th className="py-2 pr-3 font-medium">Action</th>
                    <th className="py-2 pr-3 font-medium">Actor</th>
                    <th className="py-2 pr-3 font-medium">Summary</th>
                    <th className="py-2 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                  {auditLogs.slice(0, 50).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] font-medium whitespace-nowrap">
                        {log.actionType}
                      </td>
                      <td className="py-2.5 pr-3 text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                        {log.actorEmail}
                      </td>
                      <td className="py-2.5 pr-3 text-[#09090B] dark:text-[#FAFAFA]">
                        {log.summary}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
