import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  computeEntitlements,
  DEFAULT_PLAN_CONFIGS,
  getEffectiveMonthlyLimit,
  getEffectiveMonthlyUsage,
  getTargetMutationPermissions,
} from './rbac.ts';
import type { UserAccountRecord } from '../types/rbac.ts';

function makeUser(overrides: Partial<UserAccountRecord> = {}): UserAccountRecord {
  return {
    uid: 'user_123',
    email: 'member@example.com',
    displayName: 'Test Member',
    photoURL: '',
    role: 'member',
    plan: 'free',
    status: 'active',
    monthlyUsageCount: 2,
    monthlyQuotaOverride: 0,
    usagePeriodKey: '2026-12',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('free member entitlements restrict docx export, compare, and admin console', () => {
  const ent = computeEntitlements(makeUser(), DEFAULT_PLAN_CONFIGS, 2, '2026-12');
  assert.equal(ent.canRunAiOperations, true);
  assert.equal(ent.remainingQuota, 1);
  assert.equal(ent.canExportDocx, false);
  assert.equal(ent.canCompareVersions, false);
  assert.equal(ent.canAccessAdminConsole, false);
  assert.equal(ent.canManageUserRoles, false);
});

test('non-admin users stay locked to Starter plan while paid plans are unavailable', () => {
  const ent = computeEntitlements(
    makeUser({ plan: 'pro', monthlyUsageCount: 1 }),
    DEFAULT_PLAN_CONFIGS,
    2,
    '2026-12',
    false
  );
  assert.equal(ent.plan, 'free');
  assert.equal(ent.activePlan.name, 'Starter');
  assert.equal(ent.effectiveLimit, 3);
  assert.equal(ent.remainingQuota, 2);
  assert.equal(ent.canExportDocx, false);
  assert.equal(ent.canCompareVersions, false);
  assert.equal(ent.canUsePriorityTailoring, false);
});

test('pro member unlocks docx export, version comparison, and 40 monthly resumes when paid plans are enabled', () => {
  const ent = computeEntitlements(
    makeUser({ plan: 'pro', monthlyUsageCount: 10 }),
    DEFAULT_PLAN_CONFIGS,
    12,
    '2026-12',
    true
  );
  assert.equal(ent.plan, 'pro');
  assert.equal(ent.effectiveLimit, 40);
  assert.equal(ent.remainingQuota, 30);
  assert.equal(ent.canExportDocx, true);
  assert.equal(ent.canCompareVersions, true);
  assert.equal(ent.canSaveMoreVersions, true);
});

test('quota rollover resets effective monthly usage to 0 in a new UTC month', () => {
  const user = makeUser({ monthlyUsageCount: 3, usagePeriodKey: '2026-11' });
  assert.equal(getEffectiveMonthlyUsage(user, '2026-12'), 0);
  const ent = computeEntitlements(user, DEFAULT_PLAN_CONFIGS, 0, '2026-12');
  assert.equal(ent.canRunAiOperations, true);
  assert.equal(ent.remainingQuota, 3);
});

test('future usagePeriodKey never resets effective monthly usage to 0', () => {
  const futureUser = makeUser({ monthlyUsageCount: 3, usagePeriodKey: '2099-01' });
  assert.equal(getEffectiveMonthlyUsage(futureUser, '2026-12'), 3);
  const ent = computeEntitlements(futureUser, DEFAULT_PLAN_CONFIGS, 0, '2026-12');
  assert.equal(ent.canRunAiOperations, false);
  assert.equal(ent.remainingQuota, 0);
});

test('suspended user is blocked from AI operations regardless of remaining quota', () => {
  const ent = computeEntitlements(
    makeUser({ plan: 'enterprise', status: 'suspended', monthlyUsageCount: 0 }),
    DEFAULT_PLAN_CONFIGS,
    0,
    '2026-12'
  );
  assert.equal(ent.canRunAiOperations, false);
  assert.match(ent.aiBlockReason ?? '', /suspended/i);
});

test('quota override takes precedence over plan default limit', () => {
  const limit = getEffectiveMonthlyLimit(
    { monthlyQuotaOverride: 250 },
    DEFAULT_PLAN_CONFIGS.free
  );
  assert.equal(limit, 250);
});

test('RBAC target mutation guards prevent analyst self-upgrade and admin self-suspension', () => {
  const analystSelf = getTargetMutationPermissions('analyst', 'ana_1', {
    uid: 'ana_1',
    email: 'analyst@example.com',
    role: 'analyst',
  });
  assert.equal(analystSelf.canChangePlan, false);
  assert.equal(analystSelf.canChangeRole, false);

  const analystOnMember = getTargetMutationPermissions('analyst', 'ana_1', {
    uid: 'mem_1',
    email: 'member@example.com',
    role: 'member',
  });
  assert.equal(analystOnMember.canChangePlan, true);
  assert.equal(analystOnMember.canOverrideQuota, true);
  assert.equal(analystOnMember.canChangeRole, false);
  assert.equal(analystOnMember.canChangeStatus, false);

  const adminOnBootstrapped = getTargetMutationPermissions('admin', 'adm_2', {
    uid: 'adm_1',
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    role: 'admin',
  });
  assert.equal(adminOnBootstrapped.canChangeRole, false);
  assert.equal(adminOnBootstrapped.canChangeStatus, false);
  assert.equal(adminOnBootstrapped.canChangePlan, true);
});
