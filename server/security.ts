import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';

export const MAX_TAILOR_FACTS = 400;
export const MAX_PROFILE_JSON_CHARS = 250_000;
export const MAX_AUDIT_CLAIMS = 120;
export const MAX_AUDIT_CLAIM_CHARS = 2_000;
export const MAX_AUDIT_CONTEXT_JSON_CHARS = 150_000;

/**
 * Verifies that a base64 payload begins with the standard PDF magic header (`%PDF-`, bytes 0x25 0x50 0x44 0x46 0x2D).
 * Prevents non-PDF or renamed binary files from being forwarded to the Gemini API.
 */
export function isValidPdfBase64MagicBytes(base64Payload: string): boolean {
  const cleaned = base64Payload.replace(/\s+/g, '');
  if (cleaned.length < 8) return false;
  try {
    // Decode only the first 16 base64 chars (12 bytes) to inspect magic header
    const sample = Buffer.from(cleaned.slice(0, 16), 'base64');
    if (sample.length < 5) return false;
    return (
      sample[0] === 0x25 && // %
      sample[1] === 0x50 && // P
      sample[2] === 0x44 && // D
      sample[3] === 0x46 && // F
      sample[4] === 0x2d    // -
    );
  } catch {
    return false;
  }
}

export type PayloadValidationResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/**
 * Enforces upper bounds on `/api/gemini/tailor` payloads so an authenticated caller cannot
 * submit huge JSON blobs that amplify Gemini input token costs.
 */
export function validateTailorPayloadBounds(
  approvedProfile: unknown
): PayloadValidationResult {
  if (!approvedProfile || typeof approvedProfile !== 'object') {
    return {
      ok: false,
      status: 400,
      error: 'Approved Master Profile evidence is required.',
    };
  }

  const approvedIndex = (approvedProfile as { approvedFactIndex?: Record<string, unknown> })
    .approvedFactIndex;
  if (!approvedIndex || typeof approvedIndex !== 'object') {
    return {
      ok: false,
      status: 400,
      error: 'At least one approved career fact is required before tailoring.',
    };
  }

  const factCount = Object.keys(approvedIndex).length;
  if (factCount === 0) {
    return {
      ok: false,
      status: 400,
      error: 'At least one approved career fact is required before tailoring.',
    };
  }
  if (factCount > MAX_TAILOR_FACTS) {
    return {
      ok: false,
      status: 413,
      error: `Approved profile exceeds the maximum of ${MAX_TAILOR_FACTS} career facts.`,
    };
  }

  const serializedLength = JSON.stringify(approvedProfile).length;
  if (serializedLength > MAX_PROFILE_JSON_CHARS) {
    return {
      ok: false,
      status: 413,
      error: 'Approved profile payload is too large for resume tailoring.',
    };
  }

  return { ok: true };
}

/**
 * Enforces upper bounds on `/api/gemini/audit` payloads to cap claim count, claim length,
 * and serialized context size.
 */
export function validateAuditPayloadBounds(
  claims: unknown,
  approvedProfile: unknown,
  resumeContext: unknown
): PayloadValidationResult {
  if (!Array.isArray(claims)) {
    return {
      ok: false,
      status: 400,
      error: 'Generated claims list is required for auditing.',
    };
  }

  if (claims.length > MAX_AUDIT_CLAIMS) {
    return {
      ok: false,
      status: 413,
      error: `Audit request exceeds the maximum of ${MAX_AUDIT_CLAIMS} claims.`,
    };
  }

  for (const claim of claims) {
    if (!claim || typeof claim !== 'object') {
      return {
        ok: false,
        status: 400,
        error: 'Each audit claim must be a structured object.',
      };
    }
    const text = (claim as { claim_text?: unknown }).claim_text;
    if (typeof text === 'string' && text.length > MAX_AUDIT_CLAIM_CHARS) {
      return {
        ok: false,
        status: 413,
        error: `Individual claim exceeds the ${MAX_AUDIT_CLAIM_CHARS} character limit.`,
      };
    }
  }

  if (!approvedProfile || typeof approvedProfile !== 'object') {
    return {
      ok: false,
      status: 400,
      error: 'Approved profile evidence is required for auditing.',
    };
  }

  if (JSON.stringify(approvedProfile).length > MAX_PROFILE_JSON_CHARS) {
    return {
      ok: false,
      status: 413,
      error: 'Approved profile payload is too large for factual auditing.',
    };
  }

  if (
    resumeContext !== undefined &&
    JSON.stringify(resumeContext).length > MAX_AUDIT_CONTEXT_JSON_CHARS
  ) {
    return {
      ok: false,
      status: 413,
      error: 'Resume context payload is too large for factual auditing.',
    };
  }

  return { ok: true };
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly now: () => number;
  private readonly hits = new Map<string, number[]>();

  constructor(options: RateLimiterOptions) {
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
    this.now = options.now ?? (() => Date.now());
  }

  check(key: string): RateLimitCheckResult {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const timestamps = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? current;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - current);
      this.hits.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    timestamps.push(current);
    this.hits.set(key, timestamps);

    // Opportunistic cleanup so stale IP/UID keys never grow unbounded
    if (this.hits.size > 2000) {
      for (const [entryKey, list] of this.hits.entries()) {
        if (list.length === 0 || list[list.length - 1] <= cutoff) {
          this.hits.delete(entryKey);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createApiRateLimitMiddleware(options: {
  windowMs: number;
  maxRequests: number;
  keyResolver?: (req: Request) => string;
  errorMessage?: (retryAfterSeconds: number) => string;
}) {
  const limiter = new SlidingWindowRateLimiter(options);
  return (req: Request, res: Response, next: NextFunction): void => {
    const authUid = (req as Request & { authContext?: { uid?: string } }).authContext?.uid;
    const key = options.keyResolver
      ? options.keyResolver(req)
      : authUid
        ? `uid:${authUid}`
        : `ip:${extractClientIp(req)}`;
    const result = limiter.check(key);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      const message = options.errorMessage
        ? options.errorMessage(result.retryAfterSeconds)
        : `Too many AI requests from your session. Please wait ${result.retryAfterSeconds} seconds and try again.`;
      res.status(429).json({ error: message });
      return;
    }

    next();
  };
}

/**
 * Builds an iframe-safe Content Security Policy compatible with Firebase Auth,
 * Firestore, Google Fonts, and Vite dev tooling.
 * Intentionally omits `frame-ancestors` so preview/embed iframes continue to work.
 */
export function buildContentSecurityPolicy(isProduction: boolean): string {
  const scriptSrc = [
    "'self'",
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://www.gstatic.com',
    ...(isProduction ? [] : ["'unsafe-inline'", "'unsafe-eval'"]),
  ];

  const connectSrc = [
    "'self'",
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://*.firebaseio.com',
    'https://*.firebaseapp.com',
    ...(isProduction ? [] : ['ws:', 'wss:']),
  ];

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/**
 * Applies baseline iframe-safe security headers to Express responses.
 * Intentionally omits X-Frame-Options: DENY so preview/embed iframes continue to work.
 */
export function applySecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  const isProduction = process.env.NODE_ENV === 'production';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Content-Security-Policy', buildContentSecurityPolicy(isProduction));

  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    forwardedProto === 'https' ||
    (Array.isArray(forwardedProto) && forwardedProto.includes('https'));
  if (isHttps) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );
  }
  next();
}

/**
 * Converts Express JSON body-parser errors (413 payload too large, 400 malformed JSON)
 * into clean JSON responses instead of default HTML error pages.
 */
export const jsonBodyErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (!err) {
    next();
    return;
  }
  const errObj = err as { type?: string; status?: number; statusCode?: number };
  if (errObj.type === 'entity.too.large' || errObj.status === 413 || errObj.statusCode === 413) {
    res.status(413).json({
      error: 'Request payload exceeds the allowed size limit for this endpoint.',
    });
    return;
  }
  if (err instanceof SyntaxError && (errObj.status === 400 || errObj.statusCode === 400)) {
    res.status(400).json({
      error: 'Malformed JSON request body.',
    });
    return;
  }
  next(err);
};

/**
 * Attaches an AbortController to an Express response so upstream AI work is cancelled
 * ONLY when the client disconnects before a response finishes.
 *
 * IMPORTANT: Listens to `res.on('close')` (NOT `req.on('close')`). In Node.js 16+,
 * `req` emits `'close'` as soon as body middleware (`express.json()`) finishes reading
 * the POST body, which would prematurely abort every POST request.
 */
export function attachResponseAbortController(res: Response): AbortController {
  const controller = new AbortController();
  if (res.destroyed && !res.writableEnded) {
    controller.abort();
    return controller;
  }
  const handleClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', handleClose);
  res.on('finish', () => {
    res.off('close', handleClose);
  });
  return controller;
}
