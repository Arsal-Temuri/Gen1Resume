import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { ApplicationStatus, VersionSnapshot } from '../types/history';
import type { MasterProfile } from '../types/profile';
import type {
  AccountStatus,
  PlanConfigRecord,
  PlanTier,
  RbacAuditActionType,
  RbacAuditLogRecord,
  UsageEventRecord,
  UserAccountRecord,
  UserRole,
} from '../types/rbac';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_PLAN_CONFIGS,
  getCurrentUsagePeriodKey,
  isValidAccountStatus,
  isValidPlanTier,
  isValidRole,
  PLAN_TIER_ORDER,
} from '../utils/rbac';

function timestampToIso(value: unknown, fallback: string = new Date().toISOString()): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return fallback;
}

/**
 * Recursively strips undefined object keys so Firestore writes never fail on optional TS fields.
 */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date) && !(input instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function parseUserAccountDoc(uid: string, raw: Record<string, unknown>): UserAccountRecord {
  const now = new Date().toISOString();
  return {
    uid: typeof raw.uid === 'string' ? raw.uid : uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : '',
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : '',
    role: isValidRole(raw.role) ? raw.role : 'member',
    plan: isValidPlanTier(raw.plan) ? raw.plan : 'free',
    status: isValidAccountStatus(raw.status) ? raw.status : 'active',
    monthlyUsageCount: typeof raw.monthlyUsageCount === 'number' ? raw.monthlyUsageCount : 0,
    monthlyQuotaOverride:
      typeof raw.monthlyQuotaOverride === 'number' ? raw.monthlyQuotaOverride : 0,
    usagePeriodKey:
      typeof raw.usagePeriodKey === 'string' ? raw.usagePeriodKey : getCurrentUsagePeriodKey(),
    createdAt: timestampToIso(raw.createdAt, now),
    updatedAt: timestampToIso(raw.updatedAt, now),
  };
}

function parsePlanConfigDoc(planId: PlanTier, raw: Record<string, unknown>): PlanConfigRecord {
  const fallback = DEFAULT_PLAN_CONFIGS[planId];
  return {
    planId,
    name: typeof raw.name === 'string' ? raw.name : fallback.name,
    tagline: typeof raw.tagline === 'string' ? raw.tagline : fallback.tagline,
    monthlyPriceUsd:
      typeof raw.monthlyPriceUsd === 'number' ? raw.monthlyPriceUsd : fallback.monthlyPriceUsd,
    monthlyAiLimit:
      typeof raw.monthlyAiLimit === 'number' ? raw.monthlyAiLimit : fallback.monthlyAiLimit,
    maxSavedVersions:
      typeof raw.maxSavedVersions === 'number' ? raw.maxSavedVersions : fallback.maxSavedVersions,
    allowDocxExport:
      typeof raw.allowDocxExport === 'boolean' ? raw.allowDocxExport : fallback.allowDocxExport,
    allowVersionCompare:
      typeof raw.allowVersionCompare === 'boolean'
        ? raw.allowVersionCompare
        : fallback.allowVersionCompare,
    allowPriorityTailoring:
      typeof raw.allowPriorityTailoring === 'boolean'
        ? raw.allowPriorityTailoring
        : fallback.allowPriorityTailoring,
    updatedAt: timestampToIso(raw.updatedAt, ''),
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : fallback.updatedBy,
  };
}

const LEGACY_V1_PLAN_DEFAULTS: Record<PlanTier, { price: number; limit: number }> = {
  free: { price: 0, limit: 10 },
  pro: { price: 19, limit: 75 },
  enterprise: { price: 49, limit: 500 },
};

async function seedDefaultPlanConfigsIfMissing(adminUid: string): Promise<void> {
  for (const planId of PLAN_TIER_ORDER) {
    const planPath = `planConfigs/${planId}`;
    const planRef = doc(db, 'planConfigs', planId);
    try {
      const snap = await getDoc(planRef);
      const def = DEFAULT_PLAN_CONFIGS[planId];
      if (!snap.exists()) {
        await setDoc(planRef, {
          planId: def.planId,
          name: def.name,
          tagline: def.tagline,
          monthlyPriceUsd: def.monthlyPriceUsd,
          monthlyAiLimit: def.monthlyAiLimit,
          maxSavedVersions: def.maxSavedVersions,
          allowDocxExport: def.allowDocxExport,
          allowVersionCompare: def.allowVersionCompare,
          allowPriorityTailoring: def.allowPriorityTailoring,
          updatedAt: serverTimestamp(),
          updatedBy: adminUid,
        });
      } else {
        const data = snap.data() as Record<string, unknown>;
        const legacy = LEGACY_V1_PLAN_DEFAULTS[planId];
        if (data.monthlyPriceUsd === legacy.price && data.monthlyAiLimit === legacy.limit) {
          await setDoc(
            planRef,
            {
              monthlyPriceUsd: def.monthlyPriceUsd,
              monthlyAiLimit: def.monthlyAiLimit,
              updatedAt: serverTimestamp(),
              updatedBy: adminUid,
            },
            { merge: true }
          );
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, planPath);
    }
  }
}

function isTransientFirestoreError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('offline') ||
    msg.includes('deadline')
  );
}

async function getDocWithTransientRetry(
  ref: ReturnType<typeof doc>,
  maxAttempts = 3
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await getDoc(ref);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientFirestoreError(err)) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 350));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function ensureAdminBootstrapInBackground(uid: string, email: string): void {
  void (async () => {
    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          email,
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      await seedDefaultPlanConfigsIfMissing(uid);
    } catch (err) {
      console.warn('Background admin bootstrap sync warning:', err);
    }
  })();
}

export async function bootstrapOrSyncUserAccount(firebaseUser: User): Promise<UserAccountRecord> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const displayName = (firebaseUser.displayName || email.split('@')[0] || 'User').slice(0, 120);
  const photoURL = (firebaseUser.photoURL || '').slice(0, 500);
  const isBootstrappedAdmin =
    firebaseUser.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDocWithTransientRetry(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const periodKey = getCurrentUsagePeriodKey();
    const initialPayload = {
      uid,
      email: firebaseUser.email || email,
      displayName,
      photoURL,
      role: (isBootstrappedAdmin ? 'admin' : 'member') as UserRole,
      plan: (isBootstrappedAdmin ? 'enterprise' : 'free') as PlanTier,
      status: 'active' as AccountStatus,
      monthlyUsageCount: 0,
      monthlyQuotaOverride: 0,
      usagePeriodKey: periodKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, initialPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    if (isBootstrappedAdmin) {
      ensureAdminBootstrapInBackground(uid, firebaseUser.email || email);
    }

    const nowIso = new Date().toISOString();
    return {
      uid,
      email: firebaseUser.email || email,
      displayName,
      photoURL,
      role: isBootstrappedAdmin ? 'admin' : 'member',
      plan: isBootstrappedAdmin ? 'enterprise' : 'free',
      status: 'active',
      monthlyUsageCount: 0,
      monthlyQuotaOverride: 0,
      usagePeriodKey: periodKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const parsed = parseUserAccountDoc(uid, snap.data() as Record<string, unknown>);

  // Only backfill missing displayName / photoURL (non-blocking so transient errors never drop session)
  const nextDisplayName = parsed.displayName.trim() ? parsed.displayName : displayName;
  const nextPhotoURL = parsed.photoURL.trim() ? parsed.photoURL : photoURL;
  if (parsed.displayName !== nextDisplayName || parsed.photoURL !== nextPhotoURL) {
    parsed.displayName = nextDisplayName;
    parsed.photoURL = nextPhotoURL;
    void updateDoc(userRef, {
      displayName: nextDisplayName,
      photoURL: nextPhotoURL,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Non-fatal profile backfill warning:', err);
    });
  }

  // Ensure bootstrapped admin has registry entry & seeded plans without blocking session restore
  if (isBootstrappedAdmin) {
    ensureAdminBootstrapInBackground(uid, firebaseUser.email || email);
  }

  return parsed;
}

export async function updateOwnUserProfile(
  uid: string,
  patch: { displayName: string; photoURL?: string }
): Promise<void> {
  const userPath = `users/${uid}`;
  const safeDisplayName = patch.displayName.trim().slice(0, 120);
  const safePhotoURL = (patch.photoURL ?? '').trim().slice(0, 500);
  if (!safeDisplayName) {
    throw new Error('Display name cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: safeDisplayName,
      photoURL: safePhotoURL,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccountRecord | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(parseUserAccountDoc(uid, snapshot.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribePlanConfigs(
  onData: (plans: Record<PlanTier, PlanConfigRecord>) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const state: Record<PlanTier, PlanConfigRecord> = {
    free: { ...DEFAULT_PLAN_CONFIGS.free },
    pro: { ...DEFAULT_PLAN_CONFIGS.pro },
    enterprise: { ...DEFAULT_PLAN_CONFIGS.enterprise },
  };

  const unsubscribers = PLAN_TIER_ORDER.map((planId) => {
    const path = `planConfigs/${planId}`;
    return onSnapshot(
      doc(db, 'planConfigs', planId),
      (snapshot) => {
        if (snapshot.exists()) {
          state[planId] = parsePlanConfigDoc(planId, snapshot.data() as Record<string, unknown>);
        } else {
          state[planId] = { ...DEFAULT_PLAN_CONFIGS[planId] };
        }
        onData({ ...state });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  });

  return () => {
    for (const unsub of unsubscribers) unsub();
  };
}

export function subscribeUserUsageEvents(
  uid: string,
  onData: (events: UsageEventRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/usageEvents`;
  const q = query(collection(db, 'users', uid, 'usageEvents'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: UsageEventRecord[] = snapshot.docs.map((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : uid,
          action:
            raw.action === 'extract' || raw.action === 'tailor' || raw.action === 'audit'
              ? raw.action
              : 'tailor',
          planSnapshot: isValidPlanTier(raw.planSnapshot) ? raw.planSnapshot : 'free',
          periodKey: typeof raw.periodKey === 'string' ? raw.periodKey : getCurrentUsagePeriodKey(),
          targetLabel: typeof raw.targetLabel === 'string' ? raw.targetLabel : '',
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

// ============================================================================
// Master Profile Cloud Vault
// ============================================================================

export async function loadCloudMasterProfile(
  uid: string
): Promise<{ profile: MasterProfile | null; exists: boolean }> {
  const path = `users/${uid}/vault/master`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'vault', 'master'));
    if (!snap.exists()) {
      return { profile: null, exists: false };
    }
    const raw = snap.data() as Record<string, unknown>;
    const profile: MasterProfile = {
      id: typeof raw.profileId === 'string' ? raw.profileId : `prof_${uid.slice(0, 8)}`,
      schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 2,
      isSampleData: Boolean(raw.isSampleData),
      createdAt: timestampToIso(raw.createdAt),
      updatedAt: timestampToIso(raw.updatedAt),
      header: raw.header as MasterProfile['header'],
      education: (raw.education as MasterProfile['education']) ?? [],
      experience: (raw.experience as MasterProfile['experience']) ?? [],
      projects: (raw.projects as MasterProfile['projects']) ?? [],
      skills: (raw.skills as MasterProfile['skills']) ?? [],
      credentials: (raw.credentials as MasterProfile['credentials']) ?? [],
      facts: (raw.facts as MasterProfile['facts']) ?? {},
      idCounters: raw.idCounters as MasterProfile['idCounters'],
    };
    return { profile, exists: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudMasterProfile(
  uid: string,
  profile: MasterProfile
): Promise<void> {
  const path = `users/${uid}/vault/master`;
  const ref = doc(db, 'users', uid, 'vault', 'master');

  let exists = false;
  try {
    const current = await getDoc(ref);
    exists = current.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const sanitizedBase = stripUndefined({
    profileId: profile.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'prof_default',
    schemaVersion: Math.min(10, Math.max(1, Math.floor(profile.schemaVersion || 2))),
    isSampleData: Boolean(profile.isSampleData),
    header: profile.header,
    education: profile.education.slice(0, 30),
    experience: profile.experience.slice(0, 50),
    projects: profile.projects.slice(0, 50),
    skills: profile.skills.slice(0, 300),
    credentials: (profile.credentials ?? []).slice(0, 50),
    facts: profile.facts,
    idCounters: profile.idCounters,
  });

  try {
    if (!exists) {
      await setDoc(ref, {
        ownerId: uid,
        ...sanitizedBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...sanitizedBase,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudMasterProfile(uid: string): Promise<void> {
  const path = `users/${uid}/vault/master`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vault', 'master'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Resume Version History Cloud Storage
// ============================================================================

export function subscribeCloudVersions(
  uid: string,
  onData: (versions: VersionSnapshot[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/versions`;
  const q = query(collection(db, 'users', uid, 'versions'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: VersionSnapshot[] = snapshot.docs.map((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        const createdIso = timestampToIso(raw.createdAt);
        return {
          versionId: typeof raw.versionId === 'string' ? raw.versionId : docSnap.id,
          targetRole: typeof raw.targetRole === 'string' ? raw.targetRole : 'Untitled Role',
          companyName:
            typeof raw.companyName === 'string' ? raw.companyName : 'Unspecified Company',
          jobDescription: raw.jobDescription as VersionSnapshot['jobDescription'],
          createdAt: createdIso,
          updatedAt: timestampToIso(raw.updatedAt, createdIso),
          matchScore: typeof raw.matchScore === 'number' ? raw.matchScore : 0,
          verificationScore: typeof raw.verificationScore === 'number' ? raw.verificationScore : 0,
          resume: raw.resume as VersionSnapshot['resume'],
          sourceFactIds: Array.isArray(raw.sourceFactIds)
            ? (raw.sourceFactIds as string[])
            : [],
          auditReport: raw.auditReport as VersionSnapshot['auditReport'],
          matchScoreResult: raw.matchScoreResult as VersionSnapshot['matchScoreResult'],
          profileSnapshot: (raw.profileSnapshot as VersionSnapshot['profileSnapshot']) ?? {},
          userEdits: Array.isArray(raw.userEdits)
            ? (raw.userEdits as VersionSnapshot['userEdits'])
            : [],
          auditStatus:
            raw.auditStatus === 'CLEAN' ||
            raw.auditStatus === 'HAS_PARAPHRASED' ||
            raw.auditStatus === 'NEEDS_ATTENTION'
              ? raw.auditStatus
              : 'CLEAN',
          applicationStatus: (raw.applicationStatus as ApplicationStatus) ?? 'draft',
          applicationNotes: typeof raw.applicationNotes === 'string' ? raw.applicationNotes : '',
          statusUpdatedAt:
            typeof raw.statusUpdatedAt === 'string' ? raw.statusUpdatedAt : createdIso,
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCloudVersion(uid: string, snapshot: VersionSnapshot): Promise<void> {
  const safeVersionId = snapshot.versionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/versions/${safeVersionId}`;
  const ref = doc(db, 'users', uid, 'versions', safeVersionId);

  const payload = stripUndefined({
    ownerId: uid,
    versionId: safeVersionId,
    targetRole: (snapshot.targetRole || 'Untitled Role').slice(0, 180),
    companyName: (snapshot.companyName || 'Unspecified Company').slice(0, 180),
    jobDescription: snapshot.jobDescription,
    matchScore: Math.min(100, Math.max(0, Number(snapshot.matchScore) || 0)),
    verificationScore: Math.min(100, Math.max(0, Number(snapshot.verificationScore) || 0)),
    resume: snapshot.resume,
    sourceFactIds: snapshot.sourceFactIds.slice(0, 200),
    auditReport: snapshot.auditReport,
    matchScoreResult: snapshot.matchScoreResult,
    profileSnapshot: snapshot.profileSnapshot,
    userEdits: snapshot.userEdits.slice(0, 200),
    auditStatus: snapshot.auditStatus,
    applicationStatus: snapshot.applicationStatus ?? 'draft',
    applicationNotes: (snapshot.applicationNotes ?? '').slice(0, 2000),
    statusUpdatedAt: snapshot.statusUpdatedAt || new Date().toISOString(),
  });

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudVersionTracking(
  uid: string,
  versionId: string,
  patch: {
    applicationStatus: ApplicationStatus;
    applicationNotes: string;
    statusUpdatedAt: string;
  }
): Promise<void> {
  const path = `users/${uid}/versions/${versionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'versions', versionId), {
      applicationStatus: patch.applicationStatus,
      applicationNotes: patch.applicationNotes.slice(0, 2000),
      statusUpdatedAt: patch.statusUpdatedAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudVersion(uid: string, versionId: string): Promise<void> {
  const path = `users/${uid}/versions/${versionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'versions', versionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Admin & Analyst RBAC Console Operations
// ============================================================================

export function subscribeAllUsers(
  onData: (users: UserAccountRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        parseUserAccountDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeRbacAuditLogs(
  onData: (logs: RbacAuditLogRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'rbacAuditLogs';
  return onSnapshot(
    collection(db, 'rbacAuditLogs'),
    (snapshot) => {
      const list: RbacAuditLogRecord[] = snapshot.docs.map((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          actorUid: typeof raw.actorUid === 'string' ? raw.actorUid : '',
          actorEmail: typeof raw.actorEmail === 'string' ? raw.actorEmail : '',
          actionType: (raw.actionType as RbacAuditActionType) ?? 'PLAN_CHANGE',
          targetId: typeof raw.targetId === 'string' ? raw.targetId : '',
          summary: typeof raw.summary === 'string' ? raw.summary : '',
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function adminMutateUserAccount(params: {
  actor: Pick<UserAccountRecord, 'uid' | 'email' | 'role'>;
  target: UserAccountRecord;
  nextRole?: UserRole;
  nextPlan?: PlanTier;
  nextStatus?: AccountStatus;
  nextQuotaOverride?: number;
  resetUsage?: boolean;
}): Promise<void> {
  const { actor, target, nextRole, nextPlan, nextStatus, nextQuotaOverride, resetUsage } = params;
  const userPath = `users/${target.uid}`;
  const userRef = doc(db, 'users', target.uid);
  const batch = writeBatch(db);

  const userPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const changes: string[] = [];
  let actionType: RbacAuditActionType = 'PLAN_CHANGE';

  if (nextRole && nextRole !== target.role) {
    userPatch.role = nextRole;
    changes.push(`role ${target.role} -> ${nextRole}`);
    actionType = 'ROLE_CHANGE';

    // Keep /admins/{uid} and /analysts/{uid} registries strictly synchronized with user role
    const adminRef = doc(db, 'admins', target.uid);
    const analystRef = doc(db, 'analysts', target.uid);

    if (nextRole === 'admin') {
      batch.set(adminRef, {
        uid: target.uid,
        email: target.email,
        grantedBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      if (target.role === 'analyst') {
        batch.delete(analystRef);
      }
    } else if (nextRole === 'analyst') {
      batch.set(analystRef, {
        uid: target.uid,
        email: target.email,
        grantedBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      if (target.role === 'admin') {
        batch.delete(adminRef);
      }
    } else {
      if (target.role === 'admin') {
        batch.delete(adminRef);
      }
      if (target.role === 'analyst') {
        batch.delete(analystRef);
      }
    }
  }

  if (nextPlan && nextPlan !== target.plan) {
    userPatch.plan = nextPlan;
    changes.push(`plan ${target.plan} -> ${nextPlan}`);
    if (actionType !== 'ROLE_CHANGE') actionType = 'PLAN_CHANGE';
  }

  if (nextStatus && nextStatus !== target.status) {
    userPatch.status = nextStatus;
    changes.push(`status ${target.status} -> ${nextStatus}`);
    actionType = 'STATUS_CHANGE';
  }

  if (typeof nextQuotaOverride === 'number' && nextQuotaOverride !== target.monthlyQuotaOverride) {
    const safeOverride = Math.max(0, Math.min(100000, Math.floor(nextQuotaOverride)));
    userPatch.monthlyQuotaOverride = safeOverride;
    changes.push(
      `monthly quota override ${target.monthlyQuotaOverride} -> ${safeOverride === 0 ? 'plan default' : safeOverride}`
    );
    if (actionType !== 'ROLE_CHANGE' && actionType !== 'STATUS_CHANGE') {
      actionType = 'QUOTA_OVERRIDE';
    }
  }

  if (resetUsage) {
    userPatch.monthlyUsageCount = 0;
    userPatch.usagePeriodKey = getCurrentUsagePeriodKey();
    changes.push(`reset monthly usage count (${target.monthlyUsageCount} -> 0)`);
    if (actionType !== 'ROLE_CHANGE' && actionType !== 'STATUS_CHANGE') {
      actionType = 'QUOTA_OVERRIDE';
    }
  }

  if (changes.length === 0) return;

  batch.update(userRef, userPatch);

  const logId = makeSafeId('log');
  batch.set(doc(db, 'rbacAuditLogs', logId), {
    actorUid: actor.uid,
    actorEmail: actor.email,
    actionType,
    targetId: target.uid,
    summary: `${target.email}: ${changes.join('; ')}`.slice(0, 400),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function adminSavePlanConfig(params: {
  actor: Pick<UserAccountRecord, 'uid' | 'email'>;
  config: Omit<PlanConfigRecord, 'updatedAt' | 'updatedBy'>;
}): Promise<void> {
  const { actor, config } = params;
  const planPath = `planConfigs/${config.planId}`;
  const planRef = doc(db, 'planConfigs', config.planId);

  let exists = false;
  try {
    const snap = await getDoc(planRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, planPath);
  }

  const batch = writeBatch(db);
  const payload = {
    name: config.name.trim().slice(0, 60),
    tagline: config.tagline.trim().slice(0, 200),
    monthlyPriceUsd: Math.max(0, Math.min(10000, Number(config.monthlyPriceUsd) || 0)),
    monthlyAiLimit: Math.max(1, Math.min(100000, Math.floor(config.monthlyAiLimit))),
    maxSavedVersions: Math.max(1, Math.min(10000, Math.floor(config.maxSavedVersions))),
    allowDocxExport: Boolean(config.allowDocxExport),
    allowVersionCompare: Boolean(config.allowVersionCompare),
    allowPriorityTailoring: Boolean(config.allowPriorityTailoring),
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };

  if (exists) {
    batch.update(planRef, payload);
  } else {
    batch.set(planRef, {
      planId: config.planId,
      ...payload,
    });
  }

  const logId = makeSafeId('log');
  batch.set(doc(db, 'rbacAuditLogs', logId), {
    actorUid: actor.uid,
    actorEmail: actor.email,
    actionType: 'PLAN_CONFIG_UPDATE' as RbacAuditActionType,
    targetId: config.planId,
    summary:
      `Updated ${config.planId} tier: $${payload.monthlyPriceUsd}/mo, ${payload.monthlyAiLimit} resumes/mo, ${payload.maxSavedVersions} versions, DOCX=${payload.allowDocxExport}, Compare=${payload.allowVersionCompare}`.slice(
        0,
        400
      ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, planPath);
  }
}
