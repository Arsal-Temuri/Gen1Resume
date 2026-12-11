import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApprovalStatus,
  CareerFact,
  CredentialCategory,
  FactSource,
  MasterProfile,
  ProfileHeader,
  SkillCategory,
} from '../types/profile';
import type { ExtractedResumeData } from '../types/gemini';
import {
  buildMasterProfileFromExtracted,
  createEmptyCounters,
  formatCredentialFactContent,
  mergeExtractedIntoMasterProfile,
  type MergeProfileResult,
  nextCredentialFactId,
  nextEducationEntryId,
  nextEducationFactId,
  nextExperienceBulletId,
  nextExperienceEntryId,
  nextHeaderFactId,
  nextProjectBulletId,
  nextProjectEntryId,
  nextSkillFactId,
  normalizeCredentialCategory,
  PROFILE_SCHEMA_VERSION,
  retireFactId,
} from '../utils/factIds';
import { createSampleCsGraduateProfile } from '../data/sampleProfile';
import { loadStoredProfile } from '../services/storageService';
import {
  deleteCloudMasterProfile,
  loadCloudMasterProfile,
  saveCloudMasterProfile,
} from '../services/firestoreService';
import { formatFriendlyCloudError } from '../utils/authErrors';

export interface ProfileStats {
  totalFacts: number;
  approvedFacts: number;
  pendingFacts: number;
  rejectedFacts: number;
  completionPercent: number;
  isReadyForTailoring: boolean;
}

export function useMasterProfile(userUid: string | null, isSuspended = false) {
  const [profile, setProfileState] = useState<MasterProfile | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [localDraftCandidate, setLocalDraftCandidate] = useState<MasterProfile | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<MasterProfile | null>(null);
  const persistProfileRef = useRef<(next: MasterProfile | null) => void>(() => {});
  const profileRef = useRef<MasterProfile | null>(profile);
  profileRef.current = profile;

  useEffect(() => {
    const flushPendingSave = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const pending = pendingSaveRef.current;
      if (!pending || !userUid || isSuspended) return;
      pendingSaveRef.current = null;
      void saveCloudMasterProfile(userUid, pending).catch((err) => {
        setStorageWarning(
          formatFriendlyCloudError(err, 'Unable to sync Master Profile Vault to cloud.')
        );
      });
    };

    persistProfileRef.current = (next: MasterProfile | null) => {
      if (!userUid || isSuspended) return;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (!next) {
        pendingSaveRef.current = null;
        void deleteCloudMasterProfile(userUid).catch((err) => {
          setStorageWarning(
            formatFriendlyCloudError(err, 'Unable to clear cloud Master Profile Vault.')
          );
        });
        return;
      }
      pendingSaveRef.current = next;
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        const toSave = pendingSaveRef.current;
        pendingSaveRef.current = null;
        if (!toSave) return;
        void saveCloudMasterProfile(userUid, toSave).catch((err) => {
          setStorageWarning(
            formatFriendlyCloudError(err, 'Unable to sync Master Profile Vault to cloud.')
          );
        });
      }, 350);
    };

    window.addEventListener('pagehide', flushPendingSave);

    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      flushPendingSave();
    };
  }, [userUid, isSuspended]);

  useEffect(() => {
    let cancelled = false;
    if (!userUid) {
      setProfileState(null);
      setLocalDraftCandidate(null);
      setStorageWarning(null);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    void loadCloudMasterProfile(userUid)
      .then(({ profile: cloudProfile, exists }) => {
        if (cancelled) return;
        if (exists && cloudProfile) {
          setProfileState(cloudProfile);
          setLocalDraftCandidate(null);
        } else {
          setProfileState(null);
          const local = loadStoredProfile();
          if (local.data && !local.corrupted) {
            setLocalDraftCandidate(local.data);
          } else {
            setLocalDraftCandidate(null);
          }
        }
        setCloudLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setStorageWarning(
          formatFriendlyCloudError(err, 'Unable to load your cloud Master Profile Vault.')
        );
        setCloudLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userUid]);

  const commitProfile = useCallback((next: MasterProfile | null) => {
    profileRef.current = next;
    setProfileState(next);
    if (next) setLocalDraftCandidate(null);
    persistProfileRef.current(next);
  }, []);

  const importLocalDraftToCloud = useCallback(() => {
    if (!localDraftCandidate) return;
    commitProfile(localDraftCandidate);
  }, [localDraftCandidate, commitProfile]);

  const dismissLocalDraft = useCallback(() => {
    setLocalDraftCandidate(null);
  }, []);

  const replaceFromExtracted = useCallback(
    (extracted: ExtractedResumeData, source: FactSource, isSampleData = false) => {
      const next = buildMasterProfileFromExtracted(extracted, source, {
        isSampleData,
        defaultStatus: 'PENDING',
      });
      commitProfile(next);
      setStorageWarning(null);
      return next;
    },
    [commitProfile]
  );

  const mergeFromExtracted = useCallback(
    (extracted: ExtractedResumeData, source: FactSource): MergeProfileResult => {
      if (!profile) {
        const created = buildMasterProfileFromExtracted(extracted, source, {
          isSampleData: false,
          defaultStatus: 'PENDING',
        });
        commitProfile(created);
        setStorageWarning(null);
        return {
          profile: created,
          addedFactsCount: Object.keys(created.facts).length,
          skippedDuplicatesCount: 0,
        };
      }
      const result = mergeExtractedIntoMasterProfile(profile, extracted, source, {
        defaultStatus: 'PENDING',
      });
      commitProfile(result.profile);
      setStorageWarning(null);
      return result;
    },
    [profile, commitProfile]
  );

  const loadSampleProfile = useCallback(() => {
    const sample = createSampleCsGraduateProfile();
    commitProfile(sample);
    setStorageWarning(null);
    return sample;
  }, [commitProfile]);

  const setFactStatus = useCallback(
    (factId: string, status: ApprovalStatus) => {
      setProfileState((prev) => {
        if (!prev || !prev.facts[factId]) return prev;
        const now = new Date().toISOString();
        const updated: MasterProfile = {
          ...prev,
          updatedAt: now,
          facts: {
            ...prev.facts,
            [factId]: {
              ...prev.facts[factId],
              status,
              updated_at: now,
            },
          },
        };
        persistProfileRef.current(updated);
        return updated;
      });
    },
    []
  );

  const approveAllPending = useCallback(() => {
    setProfileState((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      const nextFacts: Record<string, CareerFact> = {};
      for (const [id, fact] of Object.entries(prev.facts)) {
        nextFacts[id] =
          fact.status === 'PENDING'
            ? { ...fact, status: 'APPROVED', updated_at: now }
            : fact;
      }
      const updated: MasterProfile = {
        ...prev,
        updatedAt: now,
        facts: nextFacts,
      };
      persistProfileRef.current(updated);
      return updated;
    });
  }, []);

  /**
   * Editing a fact preserves its deterministic fact_id and forces re-approval (PENDING)
   * if it was previously APPROVED.
   */
  const editFactContent = useCallback((factId: string, newContent: string) => {
    const trimmed = newContent.trim();
    if (!trimmed) return;
    setProfileState((prev) => {
      if (!prev || !prev.facts[factId]) return prev;
      const existing = prev.facts[factId];
      if (existing.content === trimmed) return prev;
      const now = new Date().toISOString();

      const nextStatus: ApprovalStatus =
        existing.status === 'APPROVED' ? 'PENDING' : existing.status;

      const nextHeader = { ...prev.header };
      if (existing.section === 'header' && existing.field in nextHeader) {
        (nextHeader as Record<string, unknown>)[existing.field] = trimmed;
      }

      const nextSkills = prev.skills.map((s) =>
        s.factId === factId ? { ...s, name: trimmed } : s
      );

      const nextCredentials = (prev.credentials ?? []).map((c) => {
        if (c.factId !== factId) return c;
        const parts = trimmed.split('|').map((p) => p.trim());
        if (parts.length === 1) {
          return { ...c, title: trimmed };
        }
        return {
          ...c,
          title: parts[0] || c.title,
          issuer: parts[1] ?? c.issuer,
          date: parts[2] ?? c.date,
          detail: parts[3] ?? c.detail,
        };
      });

      const updated: MasterProfile = {
        ...prev,
        updatedAt: now,
        header: nextHeader,
        skills: nextSkills,
        credentials: nextCredentials,
        facts: {
          ...prev.facts,
          [factId]: {
            ...existing,
            content: trimmed,
            status: nextStatus,
            updated_at: now,
          },
        },
      };
      persistProfileRef.current(updated);
      return updated;
    });
  }, []);

  const deleteFact = useCallback((factId: string) => {
    setProfileState((prev) => {
      if (!prev || !prev.facts[factId]) return prev;
      const now = new Date().toISOString();
      const target = prev.facts[factId];
      const nextFacts = { ...prev.facts };
      delete nextFacts[factId];

      const nextCounters = retireFactId(prev.idCounters, factId);

      const nextHeader: ProfileHeader = {
        ...prev.header,
        factIds: { ...prev.header.factIds },
      };
      if (target.section === 'header') {
        const key = target.field as keyof Omit<ProfileHeader, 'factIds'>;
        if (nextHeader.factIds[key] === factId) {
          delete nextHeader.factIds[key];
          nextHeader[key] = '';
        }
      }

      const nextExperience = prev.experience.map((exp) => ({
        ...exp,
        bulletFactIds: exp.bulletFactIds.filter((id) => id !== factId),
      }));

      const nextProjects = prev.projects.map((prj) => ({
        ...prj,
        bulletFactIds: prj.bulletFactIds.filter((id) => id !== factId),
      }));

      const nextEducation = prev.education.map((edu) => ({
        ...edu,
        factIds: edu.factIds.filter((id) => id !== factId),
      }));

      const nextSkills = prev.skills.filter((sk) => sk.factId !== factId);
      const nextCredentials = (prev.credentials ?? []).filter((c) => c.factId !== factId);

      const updated: MasterProfile = {
        ...prev,
        updatedAt: now,
        header: nextHeader,
        experience: nextExperience,
        projects: nextProjects,
        education: nextEducation,
        skills: nextSkills,
        credentials: nextCredentials,
        facts: nextFacts,
        idCounters: nextCounters,
      };
      persistProfileRef.current(updated);
      return updated;
    });
  }, []);

  const ensureBaseProfile = (prev: MasterProfile | null, now: string): MasterProfile => {
    if (prev) return prev;
    return {
      id: `prof_${Date.now().toString(36)}`,
      schemaVersion: PROFILE_SCHEMA_VERSION,
      isSampleData: false,
      createdAt: now,
      updatedAt: now,
      header: {
        fullName: '',
        professionalTitle: '',
        email: '',
        phone: '',
        location: '',
        linkedinUrl: '',
        githubUrl: '',
        portfolioUrl: '',
        factIds: {},
      },
      education: [],
      experience: [],
      projects: [],
      skills: [],
      credentials: [],
      facts: {},
      idCounters: createEmptyCounters(),
    };
  };

  const upsertHeaderField = useCallback(
    (field: keyof Omit<ProfileHeader, 'factIds'>, label: string, value: string) => {
      const trimmed = value.trim();
      setProfileState((prev) => {
        const now = new Date().toISOString();
        const base = ensureBaseProfile(prev, now);
        const existingFactId = base.header.factIds[field];

        if (!trimmed) {
          if (!existingFactId) return base;
          const nextFacts = { ...base.facts };
          delete nextFacts[existingFactId];
          const nextFactIds = { ...base.header.factIds };
          delete nextFactIds[field];
          const updated: MasterProfile = {
            ...base,
            updatedAt: now,
            header: { ...base.header, [field]: '', factIds: nextFactIds },
            facts: nextFacts,
            idCounters: retireFactId(base.idCounters, existingFactId),
          };
          persistProfileRef.current(updated);
          return updated;
        }

        if (existingFactId && base.facts[existingFactId]) {
          const oldFact = base.facts[existingFactId];
          if (oldFact.content === trimmed) return base;
          const updated: MasterProfile = {
            ...base,
            updatedAt: now,
            header: { ...base.header, [field]: trimmed },
            facts: {
              ...base.facts,
              [existingFactId]: {
                ...oldFact,
                content: trimmed,
                status: oldFact.status === 'APPROVED' ? 'PENDING' : oldFact.status,
                updated_at: now,
              },
            },
          };
          persistProfileRef.current(updated);
          return updated;
        }

        const alloc = nextHeaderFactId(base.idCounters);
        const updated: MasterProfile = {
          ...base,
          updatedAt: now,
          header: {
            ...base.header,
            [field]: trimmed,
            factIds: { ...base.header.factIds, [field]: alloc.id },
          },
          facts: {
            ...base.facts,
            [alloc.id]: {
              fact_id: alloc.id,
              section: 'header',
              parent_id: 'HDR',
              field,
              label,
              content: trimmed,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: alloc.counters,
        };
        persistProfileRef.current(updated);
        return updated;
      });
    },
    []
  );

  const addManualFact = useCallback(
    (params: {
      section: 'experience' | 'projects' | 'education' | 'skills';
      parentId?: string;
      content: string;
      category?: SkillCategory;
      label?: string;
    }): string | null => {
      const trimmed = params.content.trim();
      if (!trimmed) return null;

      const now = new Date().toISOString();
      const base = ensureBaseProfile(profileRef.current, now);
      let counters = base.idCounters;
      let createdId: string | null = null;
      let updated: MasterProfile | null = null;

      if (params.section === 'skills') {
        const alloc = nextSkillFactId(counters);
        counters = alloc.counters;
        createdId = alloc.id;
        const category = params.category ?? 'Other Technical Skills';
        updated = {
          ...base,
          updatedAt: now,
          skills: [
            ...base.skills,
            { id: alloc.id, name: trimmed, category, factId: alloc.id },
          ],
          facts: {
            ...base.facts,
            [alloc.id]: {
              fact_id: alloc.id,
              section: 'skills',
              parent_id: 'SKL',
              field: 'skill',
              label: category,
              category,
              content: trimmed,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: counters,
        };
      } else if (params.section === 'experience') {
        const targetExp =
          base.experience.find((e) => e.id === params.parentId) ?? base.experience[0];
        if (!targetExp) return null;
        const alloc = nextExperienceBulletId(counters, targetExp.id);
        counters = alloc.counters;
        createdId = alloc.id;
        updated = {
          ...base,
          updatedAt: now,
          experience: base.experience.map((e) =>
            e.id === targetExp.id
              ? { ...e, bulletFactIds: [...e.bulletFactIds, alloc.id] }
              : e
          ),
          facts: {
            ...base.facts,
            [alloc.id]: {
              fact_id: alloc.id,
              section: 'experience',
              parent_id: targetExp.id,
              field: 'bullet',
              label: `${targetExp.company} — Experience Bullet`,
              content: trimmed,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: counters,
        };
      } else if (params.section === 'projects') {
        const targetPrj =
          base.projects.find((p) => p.id === params.parentId) ?? base.projects[0];
        if (!targetPrj) return null;
        const alloc = nextProjectBulletId(counters, targetPrj.id);
        counters = alloc.counters;
        createdId = alloc.id;
        updated = {
          ...base,
          updatedAt: now,
          projects: base.projects.map((p) =>
            p.id === targetPrj.id
              ? { ...p, bulletFactIds: [...p.bulletFactIds, alloc.id] }
              : p
          ),
          facts: {
            ...base.facts,
            [alloc.id]: {
              fact_id: alloc.id,
              section: 'projects',
              parent_id: targetPrj.id,
              field: 'bullet',
              label: `${targetPrj.projectName} — Project Bullet`,
              content: trimmed,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: counters,
        };
      } else if (params.section === 'education') {
        const targetEdu =
          base.education.find((e) => e.id === params.parentId) ?? base.education[0];
        if (!targetEdu) return null;
        const alloc = nextEducationFactId(counters, targetEdu.id);
        counters = alloc.counters;
        createdId = alloc.id;
        updated = {
          ...base,
          updatedAt: now,
          education: base.education.map((e) =>
            e.id === targetEdu.id ? { ...e, factIds: [...e.factIds, alloc.id] } : e
          ),
          facts: {
            ...base.facts,
            [alloc.id]: {
              fact_id: alloc.id,
              section: 'education',
              parent_id: targetEdu.id,
              field: 'achievement',
              label: params.label || 'Education Detail',
              content: trimmed,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: counters,
        };
      }

      if (!updated || !createdId) return null;
      profileRef.current = updated;
      setProfileState(updated);
      persistProfileRef.current(updated);
      return createdId;
    },
    []
  );

  const addExperienceEntry = useCallback(
    (entry: {
      company: string;
      jobTitle: string;
      employmentType: string;
      location: string;
      startDate: string;
      endDate: string;
      initialBullet?: string;
    }) => {
      setProfileState((prev) => {
        const now = new Date().toISOString();
        const base = ensureBaseProfile(prev, now);
        const entryAlloc = nextExperienceEntryId(base.idCounters);
        let counters = entryAlloc.counters;
        const parentId = entryAlloc.id;
        const metaFactId = `${parentId}-META`;
        const nextFacts: Record<string, CareerFact> = {
          ...base.facts,
          [metaFactId]: {
            fact_id: metaFactId,
            section: 'experience',
            parent_id: parentId,
            field: 'role_meta',
            label: 'Role & Dates',
            content: [
              `${entry.jobTitle.trim()} at ${entry.company.trim()}`,
              entry.employmentType.trim(),
              entry.location.trim(),
              [entry.startDate.trim(), entry.endDate.trim()].filter(Boolean).join(' – '),
            ]
              .filter(Boolean)
              .join(' | '),
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            source: 'manual_entry',
          },
        };

        const bulletFactIds: string[] = [];
        if (entry.initialBullet?.trim()) {
          const bAlloc = nextExperienceBulletId(counters, parentId);
          counters = bAlloc.counters;
          bulletFactIds.push(bAlloc.id);
          nextFacts[bAlloc.id] = {
            fact_id: bAlloc.id,
            section: 'experience',
            parent_id: parentId,
            field: 'bullet',
            label: `${entry.company.trim()} — Experience Bullet`,
            content: entry.initialBullet.trim(),
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            source: 'manual_entry',
          };
        }

        const updated: MasterProfile = {
          ...base,
          updatedAt: now,
          experience: [
            ...base.experience,
            {
              id: parentId,
              company: entry.company.trim(),
              jobTitle: entry.jobTitle.trim(),
              employmentType: entry.employmentType.trim() || 'Full-time',
              location: entry.location.trim(),
              startDate: entry.startDate.trim(),
              endDate: entry.endDate.trim(),
              metaFactId,
              bulletFactIds,
            },
          ],
          facts: nextFacts,
          idCounters: counters,
        };
        persistProfileRef.current(updated);
        return updated;
      });
    },
    []
  );

  const addProjectEntry = useCallback(
    (entry: {
      projectName: string;
      description: string;
      technologies: string[];
      projectUrl: string;
      initialBullet?: string;
    }) => {
      setProfileState((prev) => {
        const now = new Date().toISOString();
        const base = ensureBaseProfile(prev, now);
        const entryAlloc = nextProjectEntryId(base.idCounters);
        let counters = entryAlloc.counters;
        const parentId = entryAlloc.id;
        const metaFactId = `${parentId}-META`;
        const nextFacts: Record<string, CareerFact> = {
          ...base.facts,
          [metaFactId]: {
            fact_id: metaFactId,
            section: 'projects',
            parent_id: parentId,
            field: 'project_meta',
            label: 'Project Overview',
            content: [
              entry.projectName.trim(),
              entry.description.trim(),
              entry.technologies.length > 0 ? `Technologies: ${entry.technologies.join(', ')}` : '',
            ]
              .filter(Boolean)
              .join(' | '),
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            source: 'manual_entry',
          },
        };

        const bulletFactIds: string[] = [];
        if (entry.initialBullet?.trim()) {
          const bAlloc = nextProjectBulletId(counters, parentId);
          counters = bAlloc.counters;
          bulletFactIds.push(bAlloc.id);
          nextFacts[bAlloc.id] = {
            fact_id: bAlloc.id,
            section: 'projects',
            parent_id: parentId,
            field: 'bullet',
            label: `${entry.projectName.trim()} — Project Bullet`,
            content: entry.initialBullet.trim(),
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            source: 'manual_entry',
          };
        }

        const updated: MasterProfile = {
          ...base,
          updatedAt: now,
          projects: [
            ...base.projects,
            {
              id: parentId,
              projectName: entry.projectName.trim(),
              description: entry.description.trim(),
              technologies: entry.technologies,
              projectUrl: entry.projectUrl.trim(),
              metaFactId,
              bulletFactIds,
            },
          ],
          facts: nextFacts,
          idCounters: counters,
        };
        persistProfileRef.current(updated);
        return updated;
      });
    },
    []
  );

  const addEducationEntry = useCallback(
    (entry: {
      institution: string;
      degree: string;
      fieldOfStudy: string;
      startDate: string;
      graduationDate: string;
      gpa: string;
    }) => {
      setProfileState((prev) => {
        const now = new Date().toISOString();
        const base = ensureBaseProfile(prev, now);
        const entryAlloc = nextEducationEntryId(base.idCounters);
        let counters = entryAlloc.counters;
        const parentId = entryAlloc.id;

        const fAlloc = nextEducationFactId(counters, parentId);
        counters = fAlloc.counters;
        const summary = [
          `${entry.degree.trim()}${entry.fieldOfStudy.trim() ? ` in ${entry.fieldOfStudy.trim()}` : ''}`,
          entry.institution.trim(),
          [entry.startDate.trim(), entry.graduationDate.trim()].filter(Boolean).join(' – '),
          entry.gpa.trim() ? `GPA: ${entry.gpa.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' | ');

        const updated: MasterProfile = {
          ...base,
          updatedAt: now,
          education: [
            ...base.education,
            {
              id: parentId,
              institution: entry.institution.trim(),
              degree: entry.degree.trim(),
              fieldOfStudy: entry.fieldOfStudy.trim(),
              startDate: entry.startDate.trim(),
              graduationDate: entry.graduationDate.trim(),
              gpa: entry.gpa.trim(),
              relevantCoursework: [],
              academicAchievements: [],
              factIds: [fAlloc.id],
            },
          ],
          facts: {
            ...base.facts,
            [fAlloc.id]: {
              fact_id: fAlloc.id,
              section: 'education',
              parent_id: parentId,
              field: 'degree_summary',
              label: 'Degree & Institution',
              content: summary,
              status: 'PENDING',
              created_at: now,
              updated_at: now,
              source: 'manual_entry',
            },
          },
          idCounters: counters,
        };
        persistProfileRef.current(updated);
        return updated;
      });
    },
    []
  );

  const addCredentialEntry = useCallback(
    (entry: {
      category: CredentialCategory;
      title: string;
      issuer: string;
      date: string;
      detail: string;
    }): string | null => {
      const title = entry.title.trim();
      if (!title) return null;
      const category = normalizeCredentialCategory(entry.category);
      const issuer = entry.issuer.trim();
      const date = entry.date.trim();
      const detail = entry.detail.trim();

      const now = new Date().toISOString();
      const base = ensureBaseProfile(profileRef.current, now);
      const alloc = nextCredentialFactId(base.idCounters);

      const updated: MasterProfile = {
        ...base,
        updatedAt: now,
        credentials: [
          ...(base.credentials ?? []),
          {
            id: alloc.id,
            category,
            title,
            issuer,
            date,
            detail,
            factId: alloc.id,
          },
        ],
        facts: {
          ...base.facts,
          [alloc.id]: {
            fact_id: alloc.id,
            section: 'credentials',
            parent_id: 'CRD',
            field: 'credential',
            label: category,
            content: formatCredentialFactContent({ title, issuer, date, detail }),
            status: 'PENDING',
            created_at: now,
            updated_at: now,
            source: 'manual_entry',
          },
        },
        idCounters: alloc.counters,
      };

      profileRef.current = updated;
      setProfileState(updated);
      persistProfileRef.current(updated);
      return alloc.id;
    },
    []
  );

  const stats: ProfileStats = useMemo(() => {
    if (!profile) {
      return {
        totalFacts: 0,
        approvedFacts: 0,
        pendingFacts: 0,
        rejectedFacts: 0,
        completionPercent: 0,
        isReadyForTailoring: false,
      };
    }
    const all = Object.values(profile.facts);
    const totalFacts = all.length;
    const approvedFacts = all.filter((f) => f.status === 'APPROVED').length;
    const pendingFacts = all.filter((f) => f.status === 'PENDING').length;
    const rejectedFacts = all.filter((f) => f.status === 'REJECTED').length;

    // Completion considers core section coverage + approval ratio
    const sectionsWithApproved = [
      all.some((f) => f.section === 'header' && f.status === 'APPROVED'),
      all.some((f) => f.section === 'education' && f.status === 'APPROVED'),
      all.some((f) => f.section === 'experience' && f.status === 'APPROVED'),
      all.some((f) => f.section === 'projects' && f.status === 'APPROVED'),
      all.some((f) => f.section === 'skills' && f.status === 'APPROVED'),
    ].filter(Boolean).length;

    const approvalRatio = totalFacts > 0 ? approvedFacts / (totalFacts - rejectedFacts || 1) : 0;
    const completionPercent =
      totalFacts === 0
        ? 0
        : Math.min(100, Math.round((sectionsWithApproved / 5) * 40 + approvalRatio * 60));

    return {
      totalFacts,
      approvedFacts,
      pendingFacts,
      rejectedFacts,
      completionPercent,
      isReadyForTailoring: approvedFacts > 0,
    };
  }, [profile]);

  return {
    profile,
    stats,
    cloudLoading,
    localDraftCandidate,
    importLocalDraftToCloud,
    dismissLocalDraft,
    storageWarning,
    clearStorageWarning: () => setStorageWarning(null),
    commitProfile,
    replaceFromExtracted,
    mergeFromExtracted,
    loadSampleProfile,
    setFactStatus,
    approveAllPending,
    editFactContent,
    deleteFact,
    upsertHeaderField,
    addManualFact,
    addExperienceEntry,
    addProjectEntry,
    addEducationEntry,
    addCredentialEntry,
  };
}
