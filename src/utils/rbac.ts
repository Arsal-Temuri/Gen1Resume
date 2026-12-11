import type {
  AccountStatus,
  EffectiveEntitlements,
  PlanConfigRecord,
  PlanTier,
  UserAccountRecord,
  UserRole,
} from '../types/rbac';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'arsal.temuri@gmail.com';

/**
 * Global launch switch for paid tiers (Pro & Enterprise).
 * While false, Pro and Enterprise are displayed on the website as Coming Soon
 * and all non-admin users are strictly kept on the Starter (free) plan.
 * Set to true when ready to open Pro and Enterprise access.
 */
export const PAID_PLANS_AVAILABLE = false;

export const PLAN_TIER_ORDER: readonly PlanTier[] = ['free', 'pro', 'enterprise'] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  analyst: 'Ops Analyst',
  member: 'Member',
};

export const PLAN_LABELS: Record<PlanTier, string> = {
  free: 'Starter (Free)',
  pro: 'Pro',
  enterprise: 'Enterprise',
};

export const DEFAULT_PLAN_CONFIGS: Record<PlanTier, PlanConfigRecord> = {
  free: {
    planId: 'free',
    name: 'Starter',
    tagline: 'Verified resume tailoring for individual job seekers getting started.',
    monthlyPriceUsd: 0,
    monthlyAiLimit: 3,
    maxSavedVersions: 5,
    allowDocxExport: false,
    allowVersionCompare: false,
    allowPriorityTailoring: false,
    updatedAt: '',
    updatedBy: 'system',
  },
  pro: {
    planId: 'pro',
    name: 'Pro',
    tagline: 'High-volume tailoring, Word (.docx) export, and side-by-side version comparison.',
    monthlyPriceUsd: 9,
    monthlyAiLimit: 40,
    maxSavedVersions: 50,
    allowDocxExport: true,
    allowVersionCompare: true,
    allowPriorityTailoring: true,
    updatedAt: '',
    updatedBy: 'system',
  },
  enterprise: {
    planId: 'enterprise',
    name: 'Enterprise',
    tagline: 'Career coaches, power applicants, and teams with high monthly quotas and custom limits.',
    monthlyPriceUsd: 29,
    monthlyAiLimit: 200,
    maxSavedVersions: 500,
    allowDocxExport: true,
    allowVersionCompare: true,
    allowPriorityTailoring: true,
    updatedAt: '',
    updatedBy: 'system',
  },
};

export function getCurrentUsagePeriodKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getEffectiveMonthlyUsage(
  account: Pick<UserAccountRecord, 'monthlyUsageCount' | 'usagePeriodKey'>,
  currentPeriodKey: string = getCurrentUsagePeriodKey()
): number {
  if (!account.usagePeriodKey || account.usagePeriodKey < currentPeriodKey) {
    return 0;
  }
  return Math.max(0, Math.floor(account.monthlyUsageCount || 0));
}

export function getEffectiveMonthlyLimit(
  account: Pick<UserAccountRecord, 'monthlyQuotaOverride'>,
  planConfig: Pick<PlanConfigRecord, 'monthlyAiLimit'>
): number {
  if (account.monthlyQuotaOverride && account.monthlyQuotaOverride > 0) {
    return Math.floor(account.monthlyQuotaOverride);
  }
  return Math.max(1, Math.floor(planConfig.monthlyAiLimit));
}

export function isValidRole(value: unknown): value is UserRole {
  return value === 'member' || value === 'analyst' || value === 'admin';
}

export function isValidPlanTier(value: unknown): value is PlanTier {
  return value === 'free' || value === 'pro' || value === 'enterprise';
}

export function isValidAccountStatus(value: unknown): value is AccountStatus {
  return value === 'active' || value === 'suspended';
}

export function computeEntitlements(
  account: UserAccountRecord | null,
  planConfigs: Record<PlanTier, PlanConfigRecord>,
  savedVersionsCount: number,
  currentPeriodKey: string = getCurrentUsagePeriodKey(),
  paidPlansAvailable: boolean = PAID_PLANS_AVAILABLE
): EffectiveEntitlements {
  const role: UserRole = account?.role ?? 'member';
  const isAdmin = role === 'admin';
  const isAnalyst = role === 'analyst';
  const rawPlan: PlanTier = account?.plan ?? 'free';
  const plan: PlanTier = !paidPlansAvailable && !isAdmin ? 'free' : rawPlan;
  const status: AccountStatus = account?.status ?? 'active';
  const activePlan = planConfigs[plan] ?? DEFAULT_PLAN_CONFIGS[plan];

  const effectiveUsage = account ? getEffectiveMonthlyUsage(account, currentPeriodKey) : 0;
  const effectiveLimit = account
    ? getEffectiveMonthlyLimit(account, activePlan)
    : activePlan.monthlyAiLimit;
  const remainingQuota = Math.max(0, effectiveLimit - effectiveUsage);
  const quotaPercent = Math.min(100, Math.round((effectiveUsage / Math.max(1, effectiveLimit)) * 100));

  let aiBlockReason: string | null = null;
  if (!account) {
    aiBlockReason = 'Sign in with Google to run AI extraction, tailoring, and verification.';
  } else if (status === 'suspended') {
    aiBlockReason =
      'Your account is currently suspended. Contact an administrator to restore access.';
  } else if (remainingQuota <= 0) {
    aiBlockReason = paidPlansAvailable
      ? `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Upgrade your plan to tailor more resumes.`
      : `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Your Starter allowance resets next month.`;
  }

  return {
    role,
    plan,
    status,
    activePlan,
    usagePeriodKey: currentPeriodKey,
    effectiveUsage,
    effectiveLimit,
    remainingQuota,
    quotaPercent,
    maxSavedVersions: activePlan.maxSavedVersions,
    canRunAiOperations: aiBlockReason === null,
    aiBlockReason,
    canExportDocx: isAdmin || activePlan.allowDocxExport,
    canCompareVersions: isAdmin || activePlan.allowVersionCompare,
    canUsePriorityTailoring: isAdmin || activePlan.allowPriorityTailoring,
    canSaveMoreVersions: isAdmin || savedVersionsCount < activePlan.maxSavedVersions,
    canAccessAdminConsole: isAdmin || isAnalyst,
    canManageUserRoles: isAdmin,
    canManageUserPlans: isAdmin || isAnalyst,
    canSuspendUsers: isAdmin,
    canManagePlanConfigs: isAdmin,
    canViewAuditLogs: isAdmin || isAnalyst,
  };
}

export interface TargetMutationPermissions {
  canChangeRole: boolean;
  canChangePlan: boolean;
  canChangeStatus: boolean;
  canOverrideQuota: boolean;
  lockReason?: string;
}

export function getTargetMutationPermissions(
  actorRole: UserRole,
  actorUid: string,
  target: Pick<UserAccountRecord, 'uid' | 'email' | 'role'>
): TargetMutationPermissions {
  const isSelf = actorUid === target.uid;
  const isBootstrappedTarget =
    target.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  if (actorRole === 'admin') {
    if (isBootstrappedTarget) {
      return {
        canChangeRole: false,
        canChangePlan: true,
        canChangeStatus: false,
        canOverrideQuota: true,
        lockReason: 'Primary platform administrator role and active standing are protected.',
      };
    }
    if (isSelf) {
      return {
        canChangeRole: false,
        canChangePlan: true,
        canChangeStatus: false,
        canOverrideQuota: true,
        lockReason: 'Administrators cannot suspend or demote their own account.',
      };
    }
    return {
      canChangeRole: true,
      canChangePlan: true,
      canChangeStatus: true,
      canOverrideQuota: true,
    };
  }

  if (actorRole === 'analyst') {
    if (isSelf) {
      return {
        canChangeRole: false,
        canChangePlan: false,
        canChangeStatus: false,
        canOverrideQuota: false,
        lockReason: 'Analysts cannot modify their own plan or quota.',
      };
    }
    if (target.role === 'admin') {
      return {
        canChangeRole: false,
        canChangePlan: false,
        canChangeStatus: false,
        canOverrideQuota: false,
        lockReason: 'Only an Administrator can modify administrator accounts.',
      };
    }
    return {
      canChangeRole: false,
      canChangePlan: true,
      canChangeStatus: false,
      canOverrideQuota: true,
    };
  }

  return {
    canChangeRole: false,
    canChangePlan: false,
    canChangeStatus: false,
    canOverrideQuota: false,
    lockReason: 'Insufficient permissions.',
  };
}
