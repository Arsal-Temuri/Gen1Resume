import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import {
  applySecurityHeaders,
  attachResponseAbortController,
  buildContentSecurityPolicy,
  isValidPdfBase64MagicBytes,
  jsonBodyErrorHandler,
  MAX_AUDIT_CLAIMS,
  MAX_TAILOR_FACTS,
  SlidingWindowRateLimiter,
  validateAuditPayloadBounds,
  validateTailorPayloadBounds,
} from './security';

test('isValidPdfBase64MagicBytes accepts valid %PDF- payloads and rejects non-PDF files', () => {
  const validPdfBase64 = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj', 'latin1').toString('base64');
  const fakeHtmlBase64 = Buffer.from('<html><body>not a pdf</body></html>', 'utf8').toString('base64');
  const fakePngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

  assert.equal(isValidPdfBase64MagicBytes(validPdfBase64), true);
  assert.equal(isValidPdfBase64MagicBytes(fakeHtmlBase64), false);
  assert.equal(isValidPdfBase64MagicBytes(fakePngBase64), false);
  assert.equal(isValidPdfBase64MagicBytes(''), false);
});

test('SlidingWindowRateLimiter enforces per-key quota and recovers after window elapses', () => {
  let clock = 1_000_000;
  const limiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 3,
    now: () => clock,
  });

  assert.equal(limiter.check('10.0.0.1').allowed, true);
  assert.equal(limiter.check('10.0.0.1').allowed, true);
  assert.equal(limiter.check('10.0.0.1').allowed, true);

  const blocked = limiter.check('10.0.0.1');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Separate client IP is unaffected
  assert.equal(limiter.check('10.0.0.2').allowed, true);

  // Advance clock past sliding window
  clock += 61_000;
  assert.equal(limiter.check('10.0.0.1').allowed, true);
});

test('attachResponseAbortController aborts only on premature disconnect and not on normal completion', () => {
  // Case 1: Normal response lifecycle (finish -> writableEnded=true -> close)
  const normalRes = Object.assign(new EventEmitter(), {
    writableEnded: false,
    destroyed: false,
  }) as unknown as Response;
  const normalCtrl = attachResponseAbortController(normalRes);
  assert.equal(normalCtrl.signal.aborted, false);
  (normalRes as unknown as { writableEnded: boolean }).writableEnded = true;
  normalRes.emit('finish');
  normalRes.emit('close');
  assert.equal(normalCtrl.signal.aborted, false);

  // Case 2: Premature client disconnect (close before writableEnded)
  const droppedRes = Object.assign(new EventEmitter(), {
    writableEnded: false,
    destroyed: false,
  }) as unknown as Response;
  const droppedCtrl = attachResponseAbortController(droppedRes);
  assert.equal(droppedCtrl.signal.aborted, false);
  droppedRes.emit('close');
  assert.equal(droppedCtrl.signal.aborted, true);
});

test('validateTailorPayloadBounds rejects empty or oversized approved profiles', () => {
  assert.equal(validateTailorPayloadBounds(null).ok, false);
  assert.equal(validateTailorPayloadBounds({ approvedFactIndex: {} }).ok, false);
  assert.equal(
    validateTailorPayloadBounds({ approvedFactIndex: { 'EXP-1-B1': 'Built API' } }).ok,
    true
  );

  const tooManyFacts: Record<string, string> = {};
  for (let i = 0; i <= MAX_TAILOR_FACTS; i += 1) {
    tooManyFacts[`SKL-${i}`] = 'Skill';
  }
  const overFactLimit = validateTailorPayloadBounds({ approvedFactIndex: tooManyFacts });
  assert.equal(overFactLimit.ok, false);
  if (!overFactLimit.ok) assert.equal(overFactLimit.status, 413);
});

test('validateAuditPayloadBounds rejects excessive claims or oversized claim text', () => {
  const validProfile = { approvedFactIndex: { 'EXP-1-B1': 'Built API' } };
  assert.equal(
    validateAuditPayloadBounds([{ bullet_id: 'B1', claim_text: 'Built API' }], validProfile, {}).ok,
    true
  );

  const tooManyClaims = Array.from({ length: MAX_AUDIT_CLAIMS + 1 }, (_, idx) => ({
    bullet_id: `B${idx}`,
    claim_text: 'Claim',
  }));
  const overClaimCount = validateAuditPayloadBounds(tooManyClaims, validProfile, {});
  assert.equal(overClaimCount.ok, false);
  if (!overClaimCount.ok) assert.equal(overClaimCount.status, 413);

  const hugeClaim = [{ bullet_id: 'B1', claim_text: 'x'.repeat(2_500) }];
  const overClaimText = validateAuditPayloadBounds(hugeClaim, validProfile, {});
  assert.equal(overClaimText.ok, false);
  if (!overClaimText.ok) assert.equal(overClaimText.status, 413);
});

test('applySecurityHeaders sets iframe-safe CSP and sets HSTS only on HTTPS', () => {
  const headers = new Map<string, string>();
  const res = {
    setHeader: (k: string, v: string) => headers.set(k.toLowerCase(), v),
  } as unknown as Response;

  const httpsReq = {
    secure: false,
    headers: { 'x-forwarded-proto': 'https' },
  } as unknown as Request;

  let nextCalled = false;
  applySecurityHeaders(httpsReq, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.ok(headers.get('content-security-policy')?.includes("object-src 'none'"));
  assert.ok(!headers.get('content-security-policy')?.includes('frame-ancestors'));
  assert.equal(headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.equal(
    headers.get('strict-transport-security'),
    'max-age=31536000; includeSubDomains; preload'
  );

  const prodCsp = buildContentSecurityPolicy(true);
  assert.ok(!prodCsp.includes("'unsafe-eval'"));
});

test('jsonBodyErrorHandler converts entity.too.large to 413 JSON response', () => {
  let statusCode = 0;
  let body: unknown = null;
  const res = {
    status: (code: number) => {
      statusCode = code;
      return {
        json: (payload: unknown) => {
          body = payload;
        },
      };
    },
  } as unknown as Response;

  jsonBodyErrorHandler(
    { type: 'entity.too.large', status: 413 },
    {} as Request,
    res,
    () => {
      throw new Error('next should not be called');
    }
  );
  assert.equal(statusCode, 413);
  assert.ok(typeof (body as { error?: string })?.error === 'string');
});

