# Gen1Resume Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Identity & Email Verification Invariant**: Every authenticated read/write requires `request.auth != null && request.auth.token.email_verified == true`. Unverified emails can never assume bootstrapped admin privileges or write data.
2. **Anti-Privilege-Escalation Invariant**: On self-registration (`create /users/{userId}`), any non-bootstrapped user MUST create their account with `role == 'member'`, `plan == 'free'`, `status == 'active'`, `monthlyUsageCount == 0`, and `monthlyQuotaOverride == 0`. Owners can NEVER modify `role`, `plan`, `status`, `monthlyQuotaOverride`, `uid`, `email`, or `createdAt`.
3. **Trusted Role Registry Invariant**: `isAdmin()` is derived exclusively from the verified bootstrapped admin (`arsal.temuri@gmail.com` with `email_verified == true`) or document presence in `/admins/{uid}`. `isAnalyst()` is derived exclusively from `/analysts/{uid}`. Client JWT custom claims are never trusted.
4. **Monotonic Quota Counter Invariant**: An active user updating their own usage counter on `/users/{userId}` may ONLY increment `monthlyUsageCount` by `+1` within the same `usagePeriodKey`, or roll over to a strictly greater `usagePeriodKey` (`YYYY-MM`) with `monthlyUsageCount == 1`. Users can NEVER reset or decrement their own usage count.
5. **Atomic Metering Invariant**: Creating a `/users/{userId}/usageEvents/{eventId}` record requires an atomic batch update on `/users/{userId}` verified via `getAfter(...)` so usage events and quota counters never drift.
6. **Master Gate & Instant Suspension Invariant**: Every write to `/users/{userId}/vault/{vaultId}`, `/users/{userId}/versions/{versionId}`, and `/users/{userId}/usageEvents/{eventId}` checks the parent `/users/{userId}` document via `get()` to verify the user exists and `status == 'active'`. Suspending a user immediately revokes all sub-resource writes.
7. **Strict Owner PII Isolation Invariant**: Personal resume vaults (`/users/{userId}/vault/{vaultId}`) and tailored resume versions (`/users/{userId}/versions/{versionId}`) are readable and writable ONLY by the owning user (`request.auth.uid == userId`). No blanket `isSignedIn()` reads exist anywhere.
8. **Immutable Compliance Trail Invariant**: `/users/{userId}/usageEvents/{eventId}` and `/rbacAuditLogs/{logId}` are append-only (`allow update, delete: if false;`) with server-enforced `request.time` timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads

Every payload below MUST result in `PERMISSION_DENIED`:

1. **Self-Admin Registration Escalation**: Non-bootstrapped user creates `/users/attacker_uid` with `{ "role": "admin", "plan": "enterprise", ... }`.
2. **Self-Plan Upgrade Update**: Existing `member` updates `/users/member_uid` with `{ "plan": "pro", "updatedAt": "<request.time>" }`.
3. **Quota Reset / Decrement Tampering**: Existing `member` with `monthlyUsageCount: 5` updates `/users/member_uid` with `{ "monthlyUsageCount": 0, "usagePeriodKey": "2026-12", "updatedAt": "<request.time>" }`.
4. **Shadow Field Injection ("Ghost Field")**: Existing `member` updates `/users/member_uid` with `{ "displayName": "Valid", "isSuperAdmin": true, "updatedAt": "<request.time>" }`.
5. **Bootstrapped Admin Email Spoofing (Unverified)**: Unverified auth token `{ email: "arsal.temuri@gmail.com", email_verified: false }` attempts to `get` `/users/victim_uid` or write `/planConfigs/pro`.
6. **Cross-Tenant Vault PII Theft**: Authenticated user `user_b` attempts `get` on `/users/user_a/vault/master`.
7. **Cross-Tenant Version List Scraping**: Authenticated user `user_b` attempts `list` on `/users/user_a/versions` or omits `where('ownerId', '==', 'user_b')`.
8. **Suspended User Sub-Resource Write**: User with `status == 'suspended'` on `/users/user_s` attempts `create` on `/users/user_s/versions/ver_123`.
9. **Orphaned Usage Event Without Counter Increment**: Active user creates `/users/user_a/usageEvents/evt_1` outside an atomic batch (parent `monthlyUsageCount` not incremented).
10. **Analyst Escalation to Admin**: User in `/analysts/analyst_1` attempts to update `/users/member_1` with `{ "role": "admin", "updatedAt": "<request.time>" }` or modify `/admins/analyst_1`.
11. **Audit Log Tampering / Deletion**: Even an `admin` attempts `update` or `delete` on `/rbacAuditLogs/log_1`.
12. **ID Poisoning & Oversized Payload Attack**: Authenticated user creates `/users/user_a/versions/<200-char-invalid-id-with-$>` or sets `applicationNotes` to a 50KB string.

## 3. Automated Rule Verification

See `firestore.rules.test.ts` for executable rule assertions covering all 12 adversarial payloads and valid RBAC/monetization flows.
