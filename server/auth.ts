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
}

export interface AuthenticatedRequest extends Request {
  authContext?: AuthenticatedUserContext;
}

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
  fields?: Record<string, FirestoreRestValue>;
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
  const databaseId =
    config.firestoreDatabaseId && !REMIX_PLACEHOLDERS.has(config.firestoreDatabaseId)
      ? config.firestoreDatabaseId
      : '(default)';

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
  });

  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Firestore authorization lookup failed (HTTP ${response.status}).`);
  }
  return (await response.json()) as FirestoreRestDocument;
}

export interface VerifyAuthOptions {
  enforceQuota?: boolean;
  allowLastCreditBuffer?: boolean;
}

/**
 * Verifies the caller's Firebase ID token and checks their authoritative Firestore
 * account status, RBAC role, and monthly AI quota using the caller's own verified token
 * (so Firestore Security Rules apply and zero Admin IAM permissions are required).
 */
export function createFirebaseAuthMiddleware(options: VerifyAuthOptions = {}) {
  const { enforceQuota = true, allowLastCreditBuffer = false } = options;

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
      if (userDoc) {
        const rawRole = readStringField(userDoc, 'role');
        const rawPlan = readStringField(userDoc, 'plan');
        const rawStatus = readStringField(userDoc, 'status');
        if (isValidRole(rawRole)) role = rawRole;
        if (isValidPlanTier(rawPlan)) plan = rawPlan;
        if (isValidAccountStatus(rawStatus)) status = rawStatus;
        monthlyUsageCount = readNumberField(userDoc, 'monthlyUsageCount') ?? 0;
        monthlyQuotaOverride = readNumberField(userDoc, 'monthlyQuotaOverride') ?? 0;
        usagePeriodKey = readStringField(userDoc, 'usagePeriodKey') ?? currentPeriodKey;
      }

      if (status === 'suspended') {
        res.status(403).json({
          error: 'Your account is currently suspended. Contact an administrator to restore access.',
        });
        return;
      }

      let planAiLimit = DEFAULT_PLAN_CONFIGS[plan].monthlyAiLimit;
      const planDoc = await fetchFirestoreDocumentAsUser(`planConfigs/${plan}`, token);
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
        const quotaCeiling = allowLastCreditBuffer ? effectiveLimit + 1 : effectiveLimit;
        if (effectiveUsage >= quotaCeiling) {
          res.status(429).json({
            error: `Monthly AI quota reached (${effectiveUsage}/${effectiveLimit} operations in ${currentPeriodKey}). Upgrade your plan or contact an admin for a quota increase.`,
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
