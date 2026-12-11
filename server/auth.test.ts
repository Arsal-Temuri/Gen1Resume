import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTailorUsageCommitBody,
  extractBearerToken,
  getInFlightTailorCount,
  releaseInFlightTailor,
  tryReserveInFlightTailor,
} from './auth.ts';

test('extractBearerToken parses valid Bearer JWT headers', () => {
  const sampleJwt = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.signature_part_123';
  assert.equal(extractBearerToken(`Bearer ${sampleJwt}`), sampleJwt);
  assert.equal(extractBearerToken(`bearer   ${sampleJwt}  `), sampleJwt);
});

test('extractBearerToken rejects missing, malformed, or non-Bearer headers', () => {
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken(''), null);
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer not-a-jwt'), null);
  assert.equal(extractBearerToken('Bearer a.b'), null);
  assert.equal(extractBearerToken('Bearer a.b.c extra'), null);
});

test('tryReserveInFlightTailor blocks concurrent requests exceeding remaining monthly quota', () => {
  const uid = 'uid_concurrency_test_1';
  // User has 2/3 resumes used -> only 1 concurrent slot can be reserved
  const first = tryReserveInFlightTailor(uid, 2, 3);
  assert.equal(first.allowed, true);
  assert.equal(first.inFlight, 1);

  const second = tryReserveInFlightTailor(uid, 2, 3);
  assert.equal(second.allowed, false);
  assert.equal(getInFlightTailorCount(uid), 1);

  releaseInFlightTailor(uid);
  assert.equal(getInFlightTailorCount(uid), 0);

  // After release, reserving again succeeds
  const third = tryReserveInFlightTailor(uid, 2, 3);
  assert.equal(third.allowed, true);
  releaseInFlightTailor(uid);
});

test('buildTailorUsageCommitBody constructs atomic users update + usageEvents create writes', () => {
  const payload = buildTailorUsageCommitBody({
    projectId: 'demo-proj',
    databaseId: 'demo-db',
    uid: 'user_abc',
    plan: 'pro',
    currentPeriodKey: '2026-12',
    nextUsageCount: 4,
    targetLabel: 'Backend Engineer @ Acme',
    eventId: 'evt_12345',
    userDocUpdateTime: '2026-12-11T00:00:00.000Z',
  });

  assert.equal(payload.writes.length, 2);
  const [userWrite, eventWrite] = payload.writes as Array<Record<string, unknown>>;

  assert.deepEqual(userWrite.updateMask, {
    fieldPaths: ['monthlyUsageCount', 'usagePeriodKey'],
  });
  assert.deepEqual(userWrite.currentDocument, {
    updateTime: '2026-12-11T00:00:00.000Z',
  });
  assert.deepEqual(userWrite.updateTransforms, [
    { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
  ]);

  assert.deepEqual(eventWrite.currentDocument, { exists: false });
  assert.deepEqual(eventWrite.updateTransforms, [
    { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
  ]);
});
