import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  DEFAULT_PLAN_CONFIGS,
  getCurrentUsagePeriodKey,
  getEffectiveMonthlyLimit,
  getEffectiveMonthlyUsage,
  isValidAccountStatus,
  isValidPlanTier,
  isValidRole,
  PAID_PLANS_AVAILABLE,
} from '../src/utils/rbac.ts';
import type { AccountStatus, PlanTier, UserRole } from '../src/types/rbac.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

export interface AuthenticatedUserContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  plan: PlanTier;
  status: AccountStatus;
  effectiveUsage: number;
  effectiveLimit: number;
  usagePeriodKey: string;
  monthlyUsageCount: number;
  monthlyQuotaOverride: number;
  planAiLimit: number;
  userDocUpdateTime?: string;
  idToken: string;
}

export interface AuthenticatedRequest extends Request {
  authContext?: AuthenticatedUserContext;
}

export class QuotaExceededError extends Error {
  statusCode = 429;
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

export class UsageCommitError extends Error {
  statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'UsageCommitError';
  }
}

const FIRESTORE_REST_TIMEOUT_MS = 8_000;

const REMIX_PLACEHOLDERS = new Set([
  '',
  'remixed-project-id',
  'remixed-firestore-database-id',
  'YOUR_PROJECT_ID',
]);

let cachedConfig: FirebaseAppletConfig | null = null;

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId || REMIX_PLACEHOLDERS.has(parsed.projectId)) {
    throw new Error('Firebase project is not provisioned (invalid firebase-applet-config.json).');
  }
  cachedConfig = parsed;
  return parsed;
}

function getFirestoreDatabaseId(config: FirebaseAppletConfig): string {
  return config.firestoreDatabaseId && !REMIX_PLACEHOLDERS.has(config.firestoreDatabaseId)
    ? config.firestoreDatabaseId
    : '(default)';
}

function getFirebaseAdminAuth() {
  const config = loadFirebaseAppletConfig();
  // Verifying ID tokens with verifyIdToken(token) requires only projectId and NO IAM roles.
  const app = getApps().length ? getApp() : initializeApp({ projectId: config.projectId });
  return getAuth(app);
}

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;
  const trimmed = authorizationHeader.trim();
  const match = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i.exec(trimmed);
  return match ? match[1] : null;
}

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  updateTime?: string;
}

function readStringField(doc: FirestoreRestDocument, key: string): string | undefined {
  return doc.fields?.[key]?.stringValue;
}

function readNumberField(doc: FirestoreRestDocument, key: string): number | undefined {
  const field = doc.fields?.[key];
  if (!field) return undefined;
  if (typeof field.integerValue === 'string') {
    const parsed = Number.parseInt(field.integerValue, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof field.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return field.doubleValue;
  }
  return undefined;
}

async function fetchFirestoreDocumentAsUser(
  documentPath: string,
  idToken: string
): Promise<FirestoreRestDocument | null> {
  const config = loadFirebaseAppletConfig();
  const databaseId = getFirestoreDatabaseId(config);

  const encodedPath = documentPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${encodedPath}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    signal: AbortSignal.timeout(FIRESTORE_REST_TIMEOUT_MS),
  });

  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Firestore authorization lookup failed (HTTP ${response.status}).`);
  }
  return (await response.json()) as FirestoreRestDocument;
}

// Per-UID in-flight tailor concurrency guard so parallel requests cannot race past remaining credits.
const inFlightTailorByUid = new Map<string, number>();

export function getInFlightTailorCount(uid: string): number {
  return inFlightTailorByUid.get(uid) ?? 0;
}

export function tryReserveInFlightTailor(
  uid: string,
  effectiveUsage: number,
  effectiveLimit: number
): { allowed: boolean; inFlight: number } {
  const currentInFlight = inFlightTailorByUid.get(uid) ?? 0;
  if (effectiveUsage + currentInFlight >= effectiveLimit) {
    return { allowed: false, inFlight: currentInFlight };
  }
  const nextInFlight = currentInFlight + 1;
  inFlightTailorByUid.set(uid, nextInFlight);
  return { allowed: true, inFlight: nextInFlight };
}

export function releaseInFlightTailor(uid: string): void {
  const current = inFlightTailorByUid.get(uid) ?? 0;
  if (current <= 1) {
    inFlightTailorByUid.delete(uid);
  } else {
    inFlightTailorByUid.set(uid, current - 1);
  }
}

export function buildTailorUsageCommitBody(params: {
  projectId: string;
  databaseId: string;
  uid: string;
  plan: PlanTier;
  currentPeriodKey: string;
  nextUsageCount: number;
  targetLabel: string;
  eventId: string;
  userDocUpdateTime?: string;
}): { writes: Record<string, unknown>[] } {
  const baseDocPrefix = `projects/${params.projectId}/databases/${params.databaseId}/documents`;
  const userDocName = `${baseDocPrefix}/users/${params.uid}`;
  const eventDocName = `${baseDocPrefix}/users/${params.uid}/usageEvents/${params.eventId}`;

  const sanitizedLabel = params.targetLabel.trim().slice(0, 160) || 'Tailored Resume';

  const userWrite: Record<string, unknown> = {
    update: {
      name: userDocName,
      fields: {
        monthlyUsageCount: { integerValue: String(params.nextUsageCount) },
        usagePeriodKey: { stringValue: params.currentPeriodKey },
      },
    },
    updateMask: {
      fieldPaths: ['monthlyUsageCount', 'usagePeriodKey'],
    },
    updateTransforms: [
      {
        fieldPath: 'updatedAt',
        setToServerValue: 'REQUEST_TIME',
      },
    ],
  };

  if (params.userDocUpdateTime) {
    userWrite.currentDocument = { updateTime: params.userDocUpdateTime };
  } else {
    userWrite.currentDocument = { exists: true };
  }

  const eventWrite: Record<string, unknown> = {
    update: {
      name: eventDocName,
      fields: {
        ownerId: { stringValue: params.uid },
        action: { stringValue: 'tailor' },
        planSnapshot: { stringValue: params.plan },
        periodKey: { stringValue: params.currentPeriodKey },
        targetLabel: { stringValue: sanitizedLabel },
      },
    },
    updateTransforms: [
      {
        fieldPath: 'createdAt',
        setToServerValue: 'REQUEST_TIME',
      },
    ],
    currentDocument: { exists: false },
  };

  return { writes: [userWrite, eventWrite] };
}

export interface CommittedUsageSnapshot {
  used: number;
  limit: number;
  periodKey: string;
}

/**
 * Atomically increments the user's monthly tailored resume counter and writes an immutable
 * usage event in Firestore using the caller's verified ID token (so Firestore Security Rules
 * enforce all invariants and zero Admin IAM permissions are needed).
 *
 * Uses optimistic concurrency (`currentDocument.updateTime`) with one automatic re-fetch retry
 * if a concurrent write raced the user document.
 */
export async function commitServerTailorUsage(
  authContext: AuthenticatedUserContext,
  targetLabel: string
): Promise<CommittedUsageSnapshot> {
  const config = loadFirebaseAppletConfig();
  const databaseId = getFirestoreDatabaseId(config);
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:commit`;

  let plan = authContext.plan;
  let usagePeriodKey = authContext.usagePeriodKey;
  let monthlyUsageCount = authContext.monthlyUsageCount;
  let effectiveLimit = authContext.effectiveLimit;
  let userDocUpdateTime = authContext.userDocUpdateTime;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const currentPeriodKey = getCurrentUsagePeriodKey();
    const effectiveUsage = getEffectiveMonthlyUsage(
      { monthlyUsageCount, usagePeriodKey },
      currentPeriodKey
    );

    if (effectiveUsage >= effectiveLimit) {
      throw new QuotaExceededError(
        PAID_PLANS_AVAILABLE
          ? `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Upgrade your plan to tailor more resumes.`
          : `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Your Starter allowance resets next month.`
      );
    }

    const nextUsageCount = usagePeriodKey === currentPeriodKey ? effectiveUsage + 1 : 1;
    const eventId = `evt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const commitPayload = buildTailorUsageCommitBody({
      projectId: config.projectId,
      databaseId,
      uid: authContext.uid,
      plan,
      currentPeriodKey,
      nextUsageCount,
      targetLabel,
      eventId,
      userDocUpdateTime,
    });

    const response = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authContext.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commitPayload),
      signal: AbortSignal.timeout(FIRESTORE_REST_TIMEOUT_MS),
    });

    if (response.ok) {
      return {
        used: nextUsageCount,
        limit: effectiveLimit,
        periodKey: currentPeriodKey,
      };
    }

    // Retry once on optimistic concurrency conflict (400 FAILED_PRECONDITION / 409 ABORTED)
    if ((response.status === 400 || response.status === 409) && attempt === 0) {
      const freshDoc = await fetchFirestoreDocumentAsUser(
        `users/${authContext.uid}`,
        authContext.idToken
      );
      if (!freshDoc) {
        throw new UsageCommitError('Account record could not be verified while recording usage.');
      }
      const rawStatus = readStringField(freshDoc, 'status');
      if (rawStatus === 'suspended') {
        throw new UsageCommitError(
          'Your account is currently suspended. Contact an administrator to restore access.'
        );
      }
      const rawPlan = readStringField(freshDoc, 'plan');
      if (isValidPlanTier(rawPlan)) {
        plan = rawPlan;
      }
      monthlyUsageCount = readNumberField(freshDoc, 'monthlyUsageCount') ?? 0;
      const monthlyQuotaOverride = readNumberField(freshDoc, 'monthlyQuotaOverride') ?? 0;
      usagePeriodKey = readStringField(freshDoc, 'usagePeriodKey') ?? currentPeriodKey;
      userDocUpdateTime = freshDoc.updateTime;
      effectiveLimit = getEffectiveMonthlyLimit(
        { monthlyQuotaOverride },
        { monthlyAiLimit: authContext.planAiLimit }
      );
      continue;
    }

    const errorDetail = await response.text().catch(() => '');
    console.error('[server/auth] Usage commit failed:', response.status, errorDetail.slice(0, 300));
    throw new UsageCommitError(
      'Unable to record resume credit right now. Please try again in a moment.'
    );
  }

  throw new UsageCommitError(
    'Unable to record resume credit due to concurrent account updates. Please try again.'
  );
}

export interface VerifyAuthOptions {
  enforceQuota?: boolean;
}

/**
 * Verifies the caller's Firebase ID token and checks their authoritative Firestore
 * account status, RBAC role, and monthly tailored-resume quota using the caller's own
 * verified token (so Firestore Security Rules apply and zero Admin IAM permissions are required).
 */
export function createFirebaseAuthMiddleware(options: VerifyAuthOptions = {}) {
  const { enforceQuota = true } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({
        error: 'Authentication required. Please sign in with Google to use AI features.',
      });
      return;
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    } catch {
      res.status(401).json({
        error: 'Your sign-in session has expired or is invalid. Please sign in again.',
      });
      return;
    }

    if (!decoded.uid || decoded.email_verified !== true || !decoded.email) {
      res.status(403).json({
        error: 'A verified email address is required to access Gen1Resume AI endpoints.',
      });
      return;
    }

    let role: UserRole = 'member';
    let plan: PlanTier = 'free';
    let status: AccountStatus = 'active';
    let monthlyUsageCount = 0;
    let monthlyQuotaOverride = 0;
    const currentPeriodKey = getCurrentUsagePeriodKey();
    let usagePeriodKey = currentPeriodKey;

    try {
      const userDoc = await fetchFirestoreDocumentAsUser(`users/${decoded.uid}`, token);
      if (!userDoc) {
        res.status(403).json({
          error:
            'Your account profile is not initialized yet. Please wait a moment or sign in again.',
        });
        return;
      }

      const rawRole = readStringField(userDoc, 'role');
      const rawPlan = readStringField(userDoc, 'plan');
      const rawStatus = readStringField(userDoc, 'status');
      if (isValidRole(rawRole)) role = rawRole;
      if (isValidPlanTier(rawPlan)) plan = rawPlan;
      if (isValidAccountStatus(rawStatus)) status = rawStatus;
      monthlyUsageCount = readNumberField(userDoc, 'monthlyUsageCount') ?? 0;
      monthlyQuotaOverride = readNumberField(userDoc, 'monthlyQuotaOverride') ?? 0;
      usagePeriodKey = readStringField(userDoc, 'usagePeriodKey') ?? currentPeriodKey;

      if (status === 'suspended') {
        res.status(403).json({
          error: 'Your account is currently suspended. Contact an administrator to restore access.',
        });
        return;
      }

      const effectivePlan: PlanTier = !PAID_PLANS_AVAILABLE && role !== 'admin' ? 'free' : plan;
      let planAiLimit = DEFAULT_PLAN_CONFIGS[effectivePlan].monthlyAiLimit;
      const planDoc = await fetchFirestoreDocumentAsUser(`planConfigs/${effectivePlan}`, token);
      if (planDoc) {
        const configuredLimit = readNumberField(planDoc, 'monthlyAiLimit');
        if (typeof configuredLimit === 'number' && configuredLimit >= 1) {
          planAiLimit = configuredLimit;
        }
      }

      const effectiveUsage = getEffectiveMonthlyUsage(
        { monthlyUsageCount, usagePeriodKey },
        currentPeriodKey
      );
      const effectiveLimit = getEffectiveMonthlyLimit(
        { monthlyQuotaOverride },
        { monthlyAiLimit: planAiLimit }
      );

      if (enforceQuota) {
        const currentInFlight = getInFlightTailorCount(decoded.uid);
        if (effectiveUsage + currentInFlight >= effectiveLimit) {
          res.status(429).json({
            error: PAID_PLANS_AVAILABLE
              ? `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Upgrade your plan to tailor more resumes.`
              : `Monthly tailored resume limit reached (${effectiveUsage}/${effectiveLimit} resumes in ${currentPeriodKey}). Your Starter allowance resets next month.`,
          });
          return;
        }
      }

      (req as AuthenticatedRequest).authContext = {
        uid: decoded.uid,
        email: decoded.email,
        emailVerified: true,
        role,
        plan,
        status,
        effectiveUsage,
        effectiveLimit,
        usagePeriodKey,
        monthlyUsageCount,
        monthlyQuotaOverride,
        planAiLimit,
        userDocUpdateTime: userDoc.updateTime,
        idToken: token,
      };
      next();
    } catch (err) {
      console.error('[server/auth] Authorization verification error:', err);
      res.status(503).json({
        error: 'Unable to verify account authorization right now. Please try again shortly.',
      });
    }
  };
}
