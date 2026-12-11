import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  firestore: Record<string, { schema: { $ref: string }; description: string }>;
};

test('firestore.rules starts with rules_version 2 and global default-deny safety net', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const expectedMatchFragments = [
    'match /admins/{userId}',
    'match /analysts/{userId}',
    'match /users/{userId}',
    'match /vault/{vaultId}',
    'match /versions/{versionId}',
    'match /usageEvents/{eventId}',
    'match /planConfigs/{planId}',
    'match /rbacAuditLogs/{logId}',
  ];

  assert.equal(Object.keys(blueprint.firestore).length, expectedMatchFragments.length);
  for (const fragment of expectedMatchFragments) {
    assert.ok(
      rulesSource.includes(fragment),
      `Expected firestore.rules to contain match block: ${fragment}`
    );
  }
});

test('Dirty Dozen #1-#4: blocks self-admin registration, self-plan upgrades, quota resets, and shadow fields', () => {
  assert.match(
    rulesSource,
    /\(incoming\(\)\.role == 'member' && incoming\(\)\.plan == 'free'\)/,
    'Non-bootstrapped user self-registration must be restricted to member + free'
  );
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasOnly\(\['displayName', 'photoURL', 'updatedAt'\]\)/,
    'Owner profile sync must allowlist only displayName, photoURL, updatedAt'
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.monthlyUsageCount == existing\(\)\.monthlyUsageCount \+ 1/,
    'Owner usage counter must only increment monotonically by +1 in same period'
  );
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #5: email_verified == true is enforced for bootstrapped admin and all verified writes', () => {
  assert.match(
    rulesSource,
    /function isVerifiedSignedIn\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/
  );
  assert.match(
    rulesSource,
    /function isBootstrappedAdmin\(\)\s*\{\s*return isVerifiedSignedIn\(\)\s*&& request\.auth\.token\.email == 'arsal\.temuri@gmail\.com';\s*\}/
  );
});

test('Dirty Dozen #6-#7: owner PII isolation on vault and versions, no blanket signed-in reads', () => {
  assert.doesNotMatch(rulesSource, /allow read:\s*if isSignedIn\(\)/);
  assert.doesNotMatch(rulesSource, /allow list:\s*if isSignedIn\(\)/);
  assert.match(rulesSource, /allow get: if isOwner\(userId\) && vaultId == 'master';/);
  assert.match(rulesSource, /allow list: if isOwner\(userId\) && existing\(\)\.ownerId == request\.auth\.uid;/);
});

test('Dirty Dozen #8-#9: Master Gate suspension enforcement and strict getAfter atomicity on usageEvents', () => {
  assert.match(rulesSource, /function isActiveUser\(userId\)/);
  assert.match(
    rulesSource,
    /getAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)\.data\.monthlyUsageCount == get\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)\.data\.monthlyUsageCount \+ 1/
  );
});

test('Dirty Dozen #10-#12: blocks analyst self-upgrade/role escalation, locks audit logs immutable, guards IDs', () => {
  assert.match(
    rulesSource,
    /isAnalyst\(\)\s*&& request\.auth\.uid != userId\s*&& existing\(\)\.role != 'admin'\s*&& incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['plan', 'monthlyQuotaOverride', 'updatedAt'\]\)/
  );
  assert.match(rulesSource, /match \/rbacAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rulesSource, /function isValidId\(id\)[\s\S]*\^\[a-zA-Z0-9_\\\\-\]\+\$/);
});

test('Anti-rollover bypass: usagePeriodKey and usageEvents.periodKey are pinned to server currentUtcPeriodKey()', () => {
  assert.match(
    rulesSource,
    /function currentUtcPeriodKey\(\)\s*\{[\s\S]*request\.time\.year\(\)[\s\S]*request\.time\.month\(\)/,
    'currentUtcPeriodKey() must derive YYYY-MM from authoritative server request.time'
  );
  const matches = rulesSource.match(/currentUtcPeriodKey\(\)/g) ?? [];
  assert.ok(
    matches.length >= 4,
    `Expected currentUtcPeriodKey() definition + at least 3 enforcement sites (users create, users update, usageEvents create), found ${matches.length}`
  );
});

