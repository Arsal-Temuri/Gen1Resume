export type UserRole = 'member' | 'analyst' | 'admin';

export type PlanTier = 'free' | 'pro' | 'enterprise';

export type AccountStatus = 'active' | 'suspended';

export type UsageActionType = 'extract' | 'tailor' | 'audit';

export type RbacAuditActionType =
  | 'ROLE_CHANGE'
  | 'PLAN_CHANGE'
  | 'STATUS_CHANGE'
  | 'QUOTA_OVERRIDE'
  | 'PLAN_CONFIG_UPDATE';

export interface UserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  plan: PlanTier;
  status: AccountStatus;
  monthlyUsageCount: number;
  monthlyQuotaOverride: number;
  usagePeriodKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlanConfigRecord {
  planId: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  monthlyAiLimit: number;
  maxSavedVersions: number;
  allowDocxExport: boolean;
  allowVersionCompare: boolean;
  allowPriorityTailoring: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface UsageEventRecord {
  id: string;
  ownerId: string;
  action: UsageActionType;
  planSnapshot: PlanTier;
  periodKey: string;
  targetLabel: string;
  createdAt: string;
}

export interface RbacAuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actionType: RbacAuditActionType;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface EffectiveEntitlements {
  role: UserRole;
  plan: PlanTier;
  status: AccountStatus;
  activePlan: PlanConfigRecord;
  usagePeriodKey: string;
  effectiveUsage: number;
  effectiveLimit: number;
  remainingQuota: number;
  quotaPercent: number;
  maxSavedVersions: number;
  canRunAiOperations: boolean;
  aiBlockReason: string | null;
  canExportDocx: boolean;
  canCompareVersions: boolean;
  canUsePriorityTailoring: boolean;
  canSaveMoreVersions: boolean;
  canAccessAdminConsole: boolean;
  canManageUserRoles: boolean;
  canManageUserPlans: boolean;
  canSuspendUsers: boolean;
  canManagePlanConfigs: boolean;
  canViewAuditLogs: boolean;
}
