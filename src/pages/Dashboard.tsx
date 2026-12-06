import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import heroDarkDesk from '../assets/images/hero_editorial_desk_1796293960154.jpg';
import type { ProfileStats } from '../hooks/useMasterProfile';
import type { VersionSnapshot } from '../types/history';
import type { MasterProfile } from '../types/profile';
import type { EffectiveEntitlements } from '../types/rbac';
import type { AppPage } from '../components/navigation/TopNav';
import { formatShortDate } from '../utils/textUtils';
import { Button } from '../components/shared/ui';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const RING_RADIUS = 42;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const Dashboard: React.FC<{
  profile: MasterProfile | null;
  profileStats: ProfileStats;
  versions: VersionSnapshot[];
  averageVerificationScore: number | null;
  latestActivityDate: string | null;
  userName?: string;
  entitlements?: EffectiveEntitlements;
  onNavigate: (page: AppPage) => void;
  onLoadSampleProfile: () => void;
  onOpenVersion: (version: VersionSnapshot) => void;
}> = ({
  profile,
  profileStats,
  versions,
  averageVerificationScore,
  latestActivityDate,
  userName,
  entitlements,
  onNavigate,
  onLoadSampleProfile,
  onOpenVersion,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const recentVersions = versions.slice(0, 6);

  const firstName = userName?.trim().split(/\s+/)[0] || '';
  const ringPercent =
    averageVerificationScore !== null && profileStats.isReadyForTailoring
      ? averageVerificationScore
      : profileStats.completionPercent;
  const ringLabel =
    averageVerificationScore !== null && profileStats.isReadyForTailoring
      ? 'Accuracy'
      : 'Profile ready';
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, ringPercent)) / 100);

  return (
    <div className="space-y-8">
      {/* Sculptural Full-Width Editorial Hero */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
        className="relative rounded-2xl overflow-hidden border border-[#E4E4E7] dark:border-[#222226] bg-[#09090B] text-white"
      >
        {!heroImgFailed ? (
          <img
            src={heroDarkDesk}
            alt="Minimalist obsidian architectural desk with fine archival paper"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-zinc-900 via-[#121215] to-black"
          />
        )}

        {/* Measured Contrast Scrim for WCAG AA */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/78 to-[#09090B]/40"
        />

        <div className="relative z-10 px-6 py-8 sm:px-10 sm:py-11 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-5 max-w-xl">
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-400">
                {entitlements
                  ? `${entitlements.activePlan.name} plan · ${entitlements.remainingQuota} tailored resumes left`
                  : 'Your resume workspace'}
              </p>
              <h1 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] font-semibold tracking-[-0.03em] leading-[1.06] [text-wrap:balance] text-white">
                {firstName ? `Welcome back, ${firstName}.` : 'Your experience, ready to shine.'}
              </h1>
              <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                Keep your career story in one place and tailor a clean resume for every job.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                onClick={() => onNavigate(profileStats.isReadyForTailoring ? 'studio' : 'profile')}
                className="group inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-xl text-sm font-medium bg-white text-[#09090B] hover:bg-zinc-200 transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
              >
                <span>
                  {profileStats.isReadyForTailoring ? 'Create Resume' : 'Build My Profile'}
                </span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </motion.button>

              {!profile ? (
                <button
                  type="button"
                  onClick={() => {
                    onLoadSampleProfile();
                    onNavigate('profile');
                  }}
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl text-sm font-medium text-zinc-200 hover:text-white border border-white/15 hover:border-white/30 bg-white/5 hover:bg-white/10 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <span>Try Sample Profile</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl text-sm font-medium text-zinc-200 hover:text-white border border-white/15 hover:border-white/30 bg-white/5 hover:bg-white/10 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <span>My Profile</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Animated Real-Metric Radial Ring */}
          <div className="flex items-center gap-5 self-start lg:self-center shrink-0 rounded-xl bg-black/45 backdrop-blur-md border border-white/12 px-5 py-4">
            <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="5"
                />
                <motion.circle
                  cx="50"
                  cy="50"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  initial={{ strokeDashoffset: RING_CIRCUMFERENCE }}
                  animate={{ strokeDashoffset }}
                  transition={{ duration: 0.9, delay: 0.15, ease: EASE_OUT_EXPO }}
                />
              </svg>
              <span className="absolute font-mono text-lg font-semibold tabular-nums text-white">
                {ringPercent}%
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-medium text-white">{ringLabel}</p>
              <p className="text-xs text-zinc-400 font-mono tabular-nums">
                {profileStats.approvedFacts} ready · {profileStats.pendingFacts} to review
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Architectural Hairline 4-Metric Strip */}
      <motion.section
        aria-label="Workspace overview"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT_EXPO }}
        className="rounded-xl border border-[#E4E4E7] dark:border-[#222226] bg-white dark:bg-[#111113] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7] dark:divide-[#222226] overflow-hidden"
      >
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="group p-5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#17171B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
            <span>Saved highlights</span>
            <ArrowUpRight
              className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {profileStats.approvedFacts}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="group p-5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#17171B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
            <span>Saved resumes</span>
            <ArrowUpRight
              className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {versions.length}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className="group p-5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#17171B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
            <span>Avg. accuracy</span>
            <ArrowUpRight
              className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {averageVerificationScore !== null ? `${averageVerificationScore}%` : '—'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plans')}
          className="group p-5 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#17171B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
            <span>{entitlements ? 'Monthly usage' : 'Latest resume'}</span>
            <ArrowUpRight
              className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {entitlements
              ? `${entitlements.effectiveUsage}/${entitlements.effectiveLimit}`
              : latestActivityDate
                ? formatShortDate(latestActivityDate)
                : '—'}
          </p>
        </button>
      </motion.section>

      {/* Ultra-Clean Action Prompt when Vault Needs Setup or Approval */}
      {!profile ? (
        <motion.section
          aria-label="Quick start"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {[
            {
              num: '01',
              title: 'Upload your current resume',
              cta: 'Go to My Profile',
              onClick: () => onNavigate('profile'),
            },
            {
              num: '02',
              title: 'Try with a sample profile',
              cta: 'Load Example',
              onClick: () => {
                onLoadSampleProfile();
                onNavigate('profile');
              },
            },
            {
              num: '03',
              title: 'Create a tailored resume',
              cta: 'Start Tailoring',
              onClick: () => onNavigate('studio'),
            },
          ].map((item) => (
            <motion.button
              key={item.num}
              type="button"
              whileHover={{ y: -2 }}
              transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
              onClick={item.onClick}
              className="group rounded-xl border border-[#E4E4E7] dark:border-[#222226] bg-white dark:bg-[#111113] p-5 text-left flex flex-col justify-between gap-6 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA]">
                  {item.num}
                </span>
                <ArrowUpRight
                  className="w-4 h-4 text-[#71717A] group-hover:text-[#09090B] dark:group-hover:text-white transition-colors"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                  {item.title}
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">{item.cta}</p>
              </div>
            </motion.button>
          ))}
        </motion.section>
      ) : (
        profileStats.pendingFacts > 0 &&
        profileStats.approvedFacts === 0 && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#222226] bg-[#FAFAFA] dark:bg-[#111113] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-[#09090B] dark:text-[#FAFAFA]">
              <span className="font-mono tabular-nums font-semibold">
                {profileStats.pendingFacts}
              </span>{' '}
              highlights are ready for your quick review.
            </p>
            <Button variant="primary" size="sm" onClick={() => onNavigate('profile')}>
              Review Profile
            </Button>
          </div>
        )
      )}

      {/* Recent Resumes */}
      <motion.section
        aria-label="Recent resumes"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.24, ease: EASE_OUT_EXPO }}
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            Recent Resumes
          </h2>
          {versions.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              View all ({versions.length})
            </button>
          )}
        </div>

        {recentVersions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#222226] py-12 px-6 text-center space-y-4">
            <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
              No tailored resumes yet.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate(profileStats.isReadyForTailoring ? 'studio' : 'profile')}
            >
              {profileStats.isReadyForTailoring ? 'Create Your First Resume' : 'Build My Profile'}
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] dark:border-[#222226] bg-white dark:bg-[#111113]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#222226] text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  <th className="py-3 px-4">Job Title</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Job Fit</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#222226] text-sm">
                {recentVersions.map((ver) => (
                  <tr
                    key={ver.versionId}
                    className="hover:bg-[#FAFAFA] dark:hover:bg-[#17171B] transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      {ver.targetRole}
                    </td>
                    <td className="py-3 px-4 text-[#52525B] dark:text-[#A1A1AA]">
                      {ver.companyName}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#71717A] dark:text-[#A1A1AA] whitespace-nowrap">
                      {formatShortDate(ver.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
                      {ver.matchScore}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
                      {ver.verificationScore}%
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {ver.auditStatus === 'CLEAN' ? (
                        <span className="inline-flex items-center gap-1.5 text-[#059669] dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Verified</span>
                        </span>
                      ) : ver.auditStatus === 'HAS_PARAPHRASED' ? (
                        <span className="inline-flex items-center gap-1.5 text-[#D97706] dark:text-amber-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reworded</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#DC2626] dark:text-red-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Needs review</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button size="sm" variant="secondary" onClick={() => onOpenVersion(ver)}>
                        Reopen
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </div>
  );
};
