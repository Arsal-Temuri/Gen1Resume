import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuditReport } from '../types/audit';
import type { ApplicationStatus, UserEditRecord, VersionSnapshot } from '../types/history';
import type { CareerFact } from '../types/profile';
import type { GeneratedResume, JobDescription, MatchScoreResult } from '../types/resume';
import {
  createCloudVersion,
  deleteCloudVersion,
  subscribeCloudVersions,
  updateCloudVersionTracking,
} from '../services/firestoreService';

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function computeAuditStatus(auditReport: AuditReport): VersionSnapshot['auditStatus'] {
  if (auditReport.summary.unsupported_count > 0 || auditReport.summary.needs_review_count > 0) {
    return 'NEEDS_ATTENTION';
  }
  if (auditReport.summary.paraphrased_count > 0) {
    return 'HAS_PARAPHRASED';
  }
  return 'CLEAN';
}

export function useVersionHistory(userUid: string | null, isSuspended = false) {
  const [versions, setVersions] = useState<VersionSnapshot[]>([]);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);

  useEffect(() => {
    if (!userUid) {
      setVersions([]);
      setStorageWarning(null);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    const unsub = subscribeCloudVersions(
      userUid,
      (cloudVersions) => {
        setVersions(cloudVersions);
        setCloudLoading(false);
      },
      (err) => {
        setStorageWarning(err.message);
        setCloudLoading(false);
      }
    );

    return () => unsub();
  }, [userUid]);

  const commitVersions = useCallback(
    (next: VersionSnapshot[]) => {
      setVersions(next);
      if (!userUid || isSuspended) return;

      // Sync restored backup or reset state to Firestore
      void (async () => {
        try {
          if (next.length === 0) {
            await Promise.all(versions.map((v) => deleteCloudVersion(userUid, v.versionId)));
          } else {
            await Promise.all(next.map((v) => createCloudVersion(userUid, v)));
          }
        } catch (err) {
          setStorageWarning(
            err instanceof Error ? err.message : 'Unable to sync version history to Firestore.'
          );
        }
      })();
    },
    [userUid, isSuspended, versions]
  );

  const saveNewVersion = useCallback(
    (params: {
      jobDescription: JobDescription;
      resume: GeneratedResume;
      sourceFactIds: string[];
      auditReport: AuditReport;
      matchScoreResult: MatchScoreResult;
      profileFacts: Record<string, CareerFact>;
      userEdits?: UserEditRecord[];
    }): VersionSnapshot => {
      const now = new Date().toISOString();
      const snapshot: VersionSnapshot = {
        versionId: `ver_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        targetRole:
          params.jobDescription.targetRole.trim() ||
          params.resume.generation_metadata.target_role ||
          'Untitled Role',
        companyName:
          params.jobDescription.companyName.trim() ||
          params.resume.generation_metadata.company_name ||
          'Unspecified Company',
        jobDescription: deepClone(params.jobDescription),
        createdAt: now,
        updatedAt: now,
        matchScore: params.matchScoreResult.overallScore,
        verificationScore: params.auditReport.summary.verification_score,
        resume: deepClone(params.resume),
        sourceFactIds: [...params.sourceFactIds],
        auditReport: deepClone(params.auditReport),
        matchScoreResult: deepClone(params.matchScoreResult),
        profileSnapshot: deepClone(params.profileFacts),
        userEdits: deepClone(params.userEdits ?? []),
        auditStatus: computeAuditStatus(params.auditReport),
        applicationStatus: 'draft',
        applicationNotes: '',
        statusUpdatedAt: now,
      };

      setVersions((prev) => [snapshot, ...prev]);

      if (userUid && !isSuspended) {
        void createCloudVersion(userUid, snapshot).catch((err) => {
          setStorageWarning(
            err instanceof Error ? err.message : 'Could not save version to cloud history.'
          );
        });
      }

      return snapshot;
    },
    [userUid, isSuspended]
  );

  const duplicateVersion = useCallback(
    (versionId: string): VersionSnapshot | null => {
      const source = versions.find((v) => v.versionId === versionId);
      if (!source) return null;
      const now = new Date().toISOString();
      const copy: VersionSnapshot = {
        ...deepClone(source),
        versionId: `ver_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        targetRole: `${source.targetRole} (Copy)`,
        createdAt: now,
        updatedAt: now,
        applicationStatus: 'draft',
        applicationNotes: '',
        statusUpdatedAt: now,
      };
      setVersions((prev) => [copy, ...prev]);

      if (userUid && !isSuspended) {
        void createCloudVersion(userUid, copy).catch((err) => {
          setStorageWarning(
            err instanceof Error ? err.message : 'Could not duplicate version in cloud history.'
          );
        });
      }
      return copy;
    },
    [versions, userUid, isSuspended]
  );

  const updateVersionTracking = useCallback(
    (
      versionId: string,
      patch: {
        applicationStatus?: ApplicationStatus;
        applicationNotes?: string;
      }
    ) => {
      const now = new Date().toISOString();
      let resolvedStatus: ApplicationStatus = patch.applicationStatus ?? 'draft';
      let resolvedNotes = patch.applicationNotes ?? '';

      setVersions((prev) =>
        prev.map((v) => {
          if (v.versionId !== versionId) return v;
          resolvedStatus =
            patch.applicationStatus !== undefined
              ? patch.applicationStatus
              : (v.applicationStatus ?? 'draft');
          resolvedNotes =
            patch.applicationNotes !== undefined
              ? patch.applicationNotes
              : (v.applicationNotes ?? '');
          return {
            ...v,
            applicationStatus: resolvedStatus,
            applicationNotes: resolvedNotes,
            statusUpdatedAt: now,
          };
        })
      );

      if (userUid && !isSuspended) {
        void updateCloudVersionTracking(userUid, versionId, {
          applicationStatus: resolvedStatus,
          applicationNotes: resolvedNotes,
          statusUpdatedAt: now,
        }).catch((err) => {
          setStorageWarning(
            err instanceof Error ? err.message : 'Could not update application tracking in cloud.'
          );
        });
      }
    },
    [userUid, isSuspended]
  );

  const deleteVersion = useCallback(
    (versionId: string) => {
      setVersions((prev) => prev.filter((v) => v.versionId !== versionId));
      if (userUid && !isSuspended) {
        void deleteCloudVersion(userUid, versionId).catch((err) => {
          setStorageWarning(
            err instanceof Error ? err.message : 'Could not delete version from cloud history.'
          );
        });
      }
    },
    [userUid, isSuspended]
  );

  const averageVerificationScore = useMemo(() => {
    if (versions.length === 0) return null;
    const sum = versions.reduce((acc, v) => acc + v.verificationScore, 0);
    return Math.round(sum / versions.length);
  }, [versions]);

  const latestActivityDate = useMemo(() => {
    if (versions.length === 0) return null;
    return versions[0].createdAt;
  }, [versions]);

  return {
    versions,
    cloudLoading,
    storageWarning,
    clearStorageWarning: () => setStorageWarning(null),
    commitVersions,
    saveNewVersion,
    duplicateVersion,
    updateVersionTracking,
    deleteVersion,
    averageVerificationScore,
    latestActivityDate,
  };
}
