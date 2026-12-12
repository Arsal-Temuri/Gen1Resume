import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import heroDarkDesk from '../../assets/images/hero_editorial_desk.webp';
import heroLightAtelier from '../../assets/images/hero_light_atelier.webp';
import { FAQ_ITEMS } from '../../seo/catalog';
import { DEFAULT_PLAN_CONFIGS, PAID_PLANS_AVAILABLE, PLAN_TIER_ORDER } from '../../utils/rbac';
import { SiteFooter } from '../shared/SiteFooter';

type RolePresetId = 'marketing' | 'operations' | 'customer';

interface ResumeRolePreset {
  id: RolePresetId;
  tabLabel: string;
  shortLabel: string;
  roleTitle: string;
  summary: string;
  northstarTitle: string;
  northstarBullets: readonly string[];
  harborTitle: string;
  harborBullets: readonly string[];
  skills: readonly string[];
}

const RESUME_PRESETS: readonly ResumeRolePreset[] = [
  {
    id: 'marketing',
    tabLabel: 'Marketing Manager',
    shortLabel: 'Marketing',
    roleTitle: 'Marketing & Brand Manager',
    summary:
      'Results-driven marketing specialist with 6+ years growing customer retention, leading seasonal campaigns across 14 retail locations, and turning everyday customer insights into measurable revenue.',
    northstarTitle: 'Senior Marketing Coordinator',
    northstarBullets: [
      'Led a 6-person regional marketing team across 14 stores, lifting repeat customer orders by 32% in 12 months.',
      'Redesigned quarterly email and loyalty campaigns, growing returning buyer sign-ups from 18,000 to 31,500.',
      'Managed a $180K annual promotional budget and cut agency production spend by 19% through in-house templates.',
    ],
    harborTitle: 'Brand & Events Specialist',
    harborBullets: [
      'Planned and delivered a 200-guest seasonal product launch on schedule and 15% under budget.',
      'Coordinated social calendars and partner promotions that brought in 4,200 first-time store visitors.',
    ],
    skills: [
      'Campaign Strategy',
      'Customer Retention',
      'Budget Management',
      'Event Launches',
      'Team Leadership',
      'Copywriting',
    ],
  },
  {
    id: 'operations',
    tabLabel: 'Operations Lead',
    shortLabel: 'Operations',
    roleTitle: 'Operations & Program Lead',
    summary:
      'Detail-oriented operations leader with 6+ years streamlining cross-store workflows, coordinating vendor schedules, and keeping multi-team launches on time and under budget.',
    northstarTitle: 'Senior Operations Coordinator',
    northstarBullets: [
      'Directed daily workflows for a 6-person regional team supporting 14 store locations, improving on-time rollout to 98%.',
      'Built a shared vendor and inventory tracking sheet that cut weekly reporting time from 6 hours to 45 minutes.',
      'Oversaw a $180K operating budget and lowered recurring supplier costs by 19% through contract consolidation.',
    ],
    harborTitle: 'Operations & Logistics Specialist',
    harborBullets: [
      'Coordinated staffing, catering, and venue logistics for a 200-guest product launch 15% under budget.',
      'Standardized onboarding checklists for 28 new seasonal hires, reducing ramp-up time by two weeks.',
    ],
    skills: [
      'Process Improvement',
      'Vendor Coordination',
      'Budget Planning',
      'Staff Scheduling',
      'Project Delivery',
      'Excel & Reporting',
    ],
  },
  {
    id: 'customer',
    tabLabel: 'Customer Success',
    shortLabel: 'Customer',
    roleTitle: 'Customer Success Manager',
    summary:
      'Empathetic client partner with 6+ years strengthening long-term customer relationships, resolving escalated issues quickly, and turning first-time buyers into loyal advocates.',
    northstarTitle: 'Senior Client Experience Lead',
    northstarBullets: [
      'Guided a 6-person customer care team across 14 locations, increasing repeat customer orders by 32% year over year.',
      'Launched proactive post-purchase check-ins that expanded active loyalty membership from 18,000 to 31,500.',
      'Trained store managers on service recovery playbooks, raising customer satisfaction ratings from 4.3 to 4.8 out of 5.',
    ],
    harborTitle: 'Client Relations Specialist',
    harborBullets: [
      'Hosted a 200-guest VIP client showcase on schedule and 15% under budget with 96% positive attendee feedback.',
      'Managed ongoing outreach for 45 key partner accounts, maintaining a 94% annual renewal rate.',
    ],
    skills: [
      'Account Renewals',
      'Client Onboarding',
      'Service Recovery',
      'Customer Feedback',
      'Team Coaching',
      'Relationship Building',
    ],
  },
] as const;

const PLAN_DESCRIPTIONS: Record<string, string> = {
  free: 'Everything you need to build and tailor clean, honest one-page resumes for your search.',
  pro: 'Designed for active job seekers applying widely, with Word export and version comparisons.',
  enterprise: 'Built for career coaches, advisors, and teams helping multiple candidates succeed.',
};

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const AuthGate: React.FC<{
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => void;
  onDismissError: () => void;
  onNavigatePath?: (path: string) => void;
}> = ({ signingIn, authError, onSignIn, onDismissError, onNavigatePath }) => {
  const [activePresetId, setActivePresetId] = useState<RolePresetId>('marketing');
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);
  const [stageImgFailed, setStageImgFailed] = useState(false);
  const [editorialImgFailed, setEditorialImgFailed] = useState(false);

  const preset = RESUME_PRESETS.find((p) => p.id === activePresetId) ?? RESUME_PRESETS[0];

  const handleRouteLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!onNavigatePath) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#F9F8F4] text-[#0B0B0C] dark:bg-[#09090B] dark:text-[#FAFAFA] selection:bg-[#0B0B0C] selection:text-white dark:selection:bg-white dark:selection:text-[#09090B]">
      {/* Strict 3-Zone Architectural Top Bar */}
      <header className="sticky top-0 z-40 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F9F8F4]/90 dark:bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-[1220px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Clean Single-Line Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-[#0B0B0C] dark:text-[#FAFAFA] whitespace-nowrap shrink-0"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="4.5"
                className="fill-[#0B0B0C] dark:fill-[#FAFAFA]"
              />
              <path
                d="M7.5 12.5L10.5 15.5L16.5 8.5"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-[#F9F8F4] dark:stroke-[#09090B]"
              />
            </svg>
            <span className="font-display text-[17px] font-semibold tracking-tight">Gen1Resume</span>
          </a>

          {/* Zone 2: Minimal Single-Line Navigation (4 links, uncrowded) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm text-[#52525B] dark:text-[#A1A1AA]"
          >
            <a
              href="/how-it-works"
              onClick={(e) => handleRouteLink(e, '/how-it-works')}
              className="hover:text-[#0B0B0C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How it Works
            </a>
            <a
              href="/ai-resume-tailoring"
              onClick={(e) => handleRouteLink(e, '/ai-resume-tailoring')}
              className="hover:text-[#0B0B0C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              AI Tailoring
            </a>
            <a
              href="/pricing"
              onClick={(e) => handleRouteLink(e, '/pricing')}
              className="hover:text-[#0B0B0C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="/guides"
              onClick={(e) => handleRouteLink(e, '/guides')}
              className="hover:text-[#0B0B0C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Guides
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="min-h-[40px] sm:min-h-0 sm:h-9 px-4 rounded-full text-xs font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0C] dark:focus-visible:ring-white focus-visible:ring-offset-2"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Typography Block with Restrained Editorial Ambient Wash */}
        <section className="relative overflow-hidden">
          {/* Subtle Breathing Daylight / Studio Ambient Gradient */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="hero-ambient-light dark:hidden animate-hero-ambient absolute -top-28 left-1/2 -translate-x-1/2 w-[min(1100px,140vw)] h-[460px] rounded-full blur-3xl opacity-75" />
            <div className="hidden dark:block hero-ambient-dark animate-hero-ambient absolute -top-32 left-1/2 -translate-x-1/2 w-[min(1040px,135vw)] h-[440px] rounded-full blur-3xl opacity-55" />
            {/* Whisper-quiet Architectural Grid Fade */}
            <div className="hero-dot-grid absolute inset-0 opacity-[0.32] dark:opacity-[0.16]" />
          </div>

          <div className="relative z-10 max-w-[1220px] mx-auto px-4 sm:px-8 pt-10 sm:pt-20 pb-8 sm:pb-14 text-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              className="max-w-3xl mx-auto flex flex-col items-center"
            >
              <h1 className="font-display text-[clamp(2.35rem,8vw,5.4rem)] font-semibold tracking-[-0.042em] leading-[0.98] [text-wrap:balance] text-[#0B0B0C] dark:text-[#FAFAFA]">
                The resume that{' '}
                <span className="bg-gradient-to-r from-[#0B0B0C] via-[#1E3A34] to-[#047857] dark:from-white dark:via-zinc-200 dark:to-emerald-300 bg-clip-text text-transparent">
                  gets you hired.
                </span>
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="mt-4 sm:mt-5 text-[15px] sm:text-lg text-[#52525B] dark:text-[#A1A1AA] max-w-xl leading-relaxed [text-wrap:balance]"
              >
                Fact-verified AI resume tailoring. Store your real experience once and get a crisp, honest one-page ATS resume tailored to any job description in minutes.
              </motion.p>

              {/* Auth Error Banner (Only When Active) */}
              <AnimatePresence>
                {authError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    role="alert"
                    className="mt-5 w-full max-w-md rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="leading-relaxed break-words">{authError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onDismissError}
                      className="font-medium underline shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14, ease: EASE_OUT_EXPO }}
                className="mt-7 sm:mt-8 w-full sm:w-auto flex justify-center"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="group w-full sm:w-auto max-w-xs sm:max-w-none inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 rounded-full text-sm font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 shadow-sm hover:shadow-md transition-all duration-150 whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0C] dark:focus-visible:ring-white focus-visible:ring-offset-2"
                >
                  <span>{signingIn ? 'Opening workspace…' : 'Create My Resume'}</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </motion.button>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* Centerpiece: Museum-Grade Living 1-Page Resume Artifact on Studio Stone Stage */}
        <section
          id="resume-preview"
          aria-label="Interactive one-page resume preview"
          className="max-w-[1220px] mx-auto px-3 sm:px-8 pb-16 sm:pb-24"
        >
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.12, ease: EASE_OUT_EXPO }}
            className="relative rounded-[20px] sm:rounded-[32px] overflow-hidden border border-black/[0.08] dark:border-white/[0.09] bg-[#EAE7DF] dark:bg-[#111113] px-3 sm:px-10 lg:px-14 pt-5 sm:pt-10 pb-6 sm:pb-12"
          >
            {/* Subtle Architectural Studio Daylight Backdrop */}
            {!stageImgFailed && (
              <>
                <img
                  src={heroLightAtelier}
                  alt=""
                  aria-hidden="true"
                  width={1600}
                  height={1067}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setStageImgFailed(true)}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45 dark:hidden"
                />
                <img
                  src={heroDarkDesk}
                  alt=""
                  aria-hidden="true"
                  width={1600}
                  height={1067}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setStageImgFailed(true)}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-50 hidden dark:block"
                />
              </>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#F4F2EC]/65 via-[#EAE7DF]/45 to-[#DFDBD2]/75 dark:from-[#09090B]/70 dark:via-[#09090B]/50 dark:to-[#09090B]/85"
            />

            {/* Interactive Role Selector Above The Paper Sheet (Mobile-Friendly Full-Width Segmented Control) */}
            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-3 max-w-[780px] mx-auto mb-5 sm:mb-7">
              <span className="text-xs font-medium text-[#3F3F46] dark:text-zinc-300">
                Preview this resume tailored for:
              </span>

              <div
                role="tablist"
                aria-label="Choose a sample job role"
                className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center p-1 rounded-full bg-white/85 dark:bg-[#09090B]/80 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.12] shadow-sm"
              >
                {RESUME_PRESETS.map((item) => {
                  const selected = item.id === activePresetId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActivePresetId(item.id)}
                      className={`relative min-h-[36px] sm:min-h-0 px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer text-center ${
                        selected
                          ? 'text-white dark:text-[#09090B]'
                          : 'text-[#52525B] hover:text-[#0B0B0C] dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="resume-role-pill"
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="absolute inset-0 rounded-full bg-[#0B0B0C] dark:bg-white"
                        />
                      )}
                      <span className="relative z-10 sm:hidden">{item.shortLabel}</span>
                      <span className="relative z-10 hidden sm:inline">{item.tabLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* The Physical Crisp Archival 1-Page Resume Sheet */}
            <div className="relative z-10 max-w-[780px] mx-auto">
              <div className="bg-white text-[#111113] rounded-[3px] border border-black/[0.08] shadow-[0_32px_90px_-18px_rgba(0,0,0,0.28),0_4px_14px_rgba(0,0,0,0.07)] px-5 py-6 sm:px-12 sm:py-12">
                {/* Executive Resume Header */}
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5 pb-4 border-b-[1.5px] border-[#111113]">
                  <div className="min-w-0">
                    <p className="font-display text-xl sm:text-[28px] font-semibold tracking-[-0.02em] text-[#09090B] leading-none">
                      Claire Bennett
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#52525B]">
                      <span>Seattle, WA</span>
                      <span aria-hidden="true">·</span>
                      <span className="break-all sm:break-normal">claire.bennett@email.com</span>
                      <span aria-hidden="true">·</span>
                      <span>(206) 555-0148</span>
                      <span aria-hidden="true" className="hidden sm:inline">
                        ·
                      </span>
                      <span className="hidden sm:inline">linkedin.com/in/clairebennett</span>
                    </div>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={preset.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                      className="text-xs font-medium text-[#3F3F46] whitespace-nowrap shrink-0 mt-1 sm:mt-0"
                    >
                      {preset.roleTitle}
                    </motion.span>
                  </AnimatePresence>
                </div>

                {/* Animated Live-Tailored Resume Body */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={preset.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="mt-5 space-y-5 sm:space-y-6 text-left"
                  >
                    {/* Summary */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold tracking-[0.14em] text-[#71717A] uppercase">
                        Summary
                      </p>
                      <p className="text-[12.5px] sm:text-[13.5px] leading-[1.6] text-[#27272A]">
                        {preset.summary}
                      </p>
                    </div>

                    {/* Experience */}
                    <div className="space-y-4">
                      <p className="text-[10px] font-semibold tracking-[0.14em] text-[#71717A] uppercase border-b border-black/[0.08] pb-1.5">
                        Experience
                      </p>

                      {/* Job 1 */}
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5">
                          <p className="text-[13px] sm:text-[14px] font-semibold text-[#09090B]">
                            Northstar Retail Group{' '}
                            <span className="font-normal text-[#52525B] block sm:inline">
                              — {preset.northstarTitle}
                            </span>
                          </p>
                          <span className="text-[11px] font-mono tabular-nums text-[#71717A] whitespace-nowrap">
                            2022 – Present · Seattle, WA
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-[12px] sm:text-[13px] leading-[1.58] text-[#27272A]">
                          {preset.northstarBullets.map((bullet, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span
                                aria-hidden="true"
                                className="mt-[8px] w-1 h-1 rounded-full bg-[#18181B] shrink-0"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Job 2 */}
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5">
                          <p className="text-[13px] sm:text-[14px] font-semibold text-[#09090B]">
                            Harbor &amp; Pine Co.{' '}
                            <span className="font-normal text-[#52525B] block sm:inline">
                              — {preset.harborTitle}
                            </span>
                          </p>
                          <span className="text-[11px] font-mono tabular-nums text-[#71717A] whitespace-nowrap">
                            2019 – 2022 · Portland, OR
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-[12px] sm:text-[13px] leading-[1.58] text-[#27272A]">
                          {preset.harborBullets.map((bullet, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span
                                aria-hidden="true"
                                className="mt-[8px] w-1 h-1 rounded-full bg-[#18181B] shrink-0"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Education & Skills Footer Inside Resume */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 pt-4 border-t border-black/[0.08]">
                      <div className="sm:col-span-5 space-y-1">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-[#71717A] uppercase">
                          Education
                        </p>
                        <p className="text-[12.5px] font-medium text-[#09090B]">
                          B.A. in Communications
                        </p>
                        <p className="text-[11.5px] text-[#52525B] font-mono tabular-nums">
                          University of Washington · 2019
                        </p>
                      </div>

                      <div className="sm:col-span-7 space-y-1">
                        <p className="text-[10px] font-semibold tracking-[0.14em] text-[#71717A] uppercase">
                          Core Skills
                        </p>
                        <p className="text-[12px] sm:text-[12.5px] leading-[1.6] text-[#27272A]">
                          {preset.skills.join(' · ')}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Quiet Editorial Footnote Under The Physical Paper */}
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-xs text-[#3F3F46] dark:text-zinc-300 px-1 text-center sm:text-left">
                <span>Formatted to fit cleanly on one page</span>
                <span className="inline-flex items-center gap-1.5 text-[#047857] dark:text-emerald-400 font-medium">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Every line stays true to your real work</span>
                </span>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Graphical Problem -> Solution Diagram Section */}
        <section
          id="problem-solution"
          aria-label="The problem and our solution"
          className="border-t border-black/[0.07] dark:border-white/[0.08] bg-[#F4F2EC] dark:bg-[#0D0D10]"
        >
          <div className="max-w-[1220px] mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-10 sm:space-y-14">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                Why Gen1Resume exists
              </p>
              <h2 className="font-display text-3xl sm:text-[42px] font-semibold tracking-[-0.035em] leading-[1.06] [text-wrap:balance] text-[#0B0B0C] dark:text-[#FAFAFA]">
                Why most resumes miss the mark.
              </h2>
              <p className="text-sm sm:text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                Sending one generic resume gets overlooked—and letting ordinary AI guess adds things you never actually did.
              </p>
            </div>

            {/* Side-by-Side Architectural Flow Diagrams */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* LEFT: THE PROBLEM DIAGRAM */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#FAF9F6] dark:bg-[#111113] p-5 sm:p-8 flex flex-col justify-between gap-7"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#71717A] dark:text-zinc-400">
                      The Problem
                    </span>
                    <span className="font-mono text-[11px] text-[#71717A] dark:text-zinc-500">
                      Before Gen1Resume
                    </span>
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Slow rewrites or risky AI guesswork
                  </h3>
                </div>

                {/* Precision Graphical Problem Flow Diagram */}
                <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#F2F0EA]/70 dark:bg-[#0B0B0D] p-4 sm:p-6">
                  <div className="flex flex-col items-center">
                    {/* Top Origin Node */}
                    <div className="w-full max-w-[260px] rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#151518] px-4 py-3 flex items-center gap-3">
                      <FileText
                        className="w-4 h-4 text-[#71717A] dark:text-zinc-400 shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0B0B0C] dark:text-white truncate">
                          One Old Resume
                        </p>
                        <p className="text-[11px] text-[#71717A] dark:text-zinc-400 truncate">
                          Same wording for every job
                        </p>
                      </div>
                    </div>

                    {/* Branching Dashed SVG Connectors (Desktop/Tablet) + Vertical Arrow (Mobile) */}
                    <svg
                      viewBox="0 0 40 28"
                      className="sm:hidden w-10 h-7 text-black/25 dark:text-white/25"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M20 0 V26"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path d="M16 21 L20 26 L24 21" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    <svg
                      viewBox="0 0 320 46"
                      className="hidden sm:block w-full max-w-[320px] h-11 text-black/25 dark:text-white/25"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M160 0 V18 C160 25 80 19 80 34 V44"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path
                        d="M160 0 V18 C160 25 240 19 240 34 V44"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path d="M76 39 L80 44 L84 39" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M236 39 L240 44 L244 39" stroke="currentColor" strokeWidth="1.5" />
                    </svg>

                    {/* Two Friction Nodes Side-by-Side */}
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#151518] p-3.5 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#27272A] dark:text-zinc-200">
                          <Clock className="w-3.5 h-3.5 text-[#71717A] shrink-0" aria-hidden="true" />
                          <span>Manual Rewriting</span>
                        </div>
                        <p className="text-[11px] text-[#71717A] dark:text-zinc-400 leading-relaxed">
                          Hours spent editing every time you apply for a different role.
                        </p>
                      </div>

                      <div className="rounded-lg border border-red-200/80 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/25 p-3.5 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#991B1B] dark:text-red-300">
                          <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Ordinary AI Tools</span>
                        </div>
                        <p className="text-[11px] text-[#7F1D1D]/80 dark:text-red-200/75 leading-relaxed">
                          <span className="line-through opacity-75">“Managed $10M team”</span> — invents claims you never made.
                        </p>
                      </div>
                    </div>

                    {/* Converging Dashed Connector (Desktop/Tablet) + Vertical Arrow (Mobile) */}
                    <svg
                      viewBox="0 0 40 28"
                      className="sm:hidden w-10 h-7 text-black/25 dark:text-white/25"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M20 0 V26"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path d="M16 21 L20 26 L24 21" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    <svg
                      viewBox="0 0 320 42"
                      className="hidden sm:block w-full max-w-[320px] h-10 text-black/25 dark:text-white/25"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M80 0 V14 C80 24 160 18 160 32 V40"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path
                        d="M240 0 V14 C240 24 160 18 160 32 V40"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                      />
                      <path d="M156 35 L160 40 L164 35" stroke="currentColor" strokeWidth="1.5" />
                    </svg>

                    {/* Bottom Outcome Node */}
                    <div className="w-full max-w-[280px] rounded-lg border border-dashed border-black/[0.15] dark:border-white/[0.16] px-4 py-2.5 text-center">
                      <p className="text-xs font-medium text-[#52525B] dark:text-zinc-400">
                        Missed interviews or awkward questions
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  You should never have to choose between spending your whole evening formatting or sending a resume with exaggerated claims.
                </p>
              </motion.div>

              {/* RIGHT: THE SOLUTION DIAGRAM */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="rounded-2xl border border-[#0B0B0C]/15 dark:border-white/[0.16] bg-white dark:bg-[#141418] p-5 sm:p-8 flex flex-col justify-between gap-7 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.14)]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#047857] dark:text-emerald-400">
                      The Solution
                    </span>
                    <span className="font-mono text-[11px] text-[#71717A] dark:text-zinc-400">
                      With Gen1Resume
                    </span>
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Your real story, shaped for every role
                  </h3>
                </div>

                {/* Precision Graphical Solution Flow Diagram */}
                <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[#FAF9F6] dark:bg-[#0B0B0D] p-4 sm:p-6">
                  <div className="flex flex-col items-center">
                    {/* Two Clean Inputs Side-by-Side */}
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#16161A] p-3.5 flex items-center gap-3">
                        <FileText
                          className="w-4 h-4 text-[#0B0B0C] dark:text-white shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0B0B0C] dark:text-white truncate">
                            Your Real History
                          </p>
                          <p className="text-[11px] text-[#71717A] dark:text-zinc-400 truncate">
                            Saved once in your profile
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#16161A] p-3.5 flex items-center gap-3">
                        <Briefcase
                          className="w-4 h-4 text-[#0B0B0C] dark:text-white shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0B0B0C] dark:text-white truncate">
                            Any Job Listing
                          </p>
                          <p className="text-[11px] text-[#71717A] dark:text-zinc-400 truncate">
                            Paste the role you want
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Smooth Converging Solid Animated SVG Flow Lines (Desktop/Tablet) + Vertical Arrow (Mobile) */}
                    <svg
                      viewBox="0 0 40 30"
                      className="sm:hidden w-10 h-8 text-[#059669] dark:text-emerald-400"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M20 0 V28"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                      />
                      <path d="M16 23 L20 28 L24 23" stroke="currentColor" strokeWidth="1.75" />
                    </svg>
                    <svg
                      viewBox="0 0 320 44"
                      className="hidden sm:block w-full max-w-[320px] h-11 text-[#059669] dark:text-emerald-400"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M80 0 V14 C80 24 160 18 160 32 V42"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
                      />
                      <motion.path
                        d="M240 0 V14 C240 24 160 18 160 32 V42"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
                      />
                      <path d="M156 37 L160 42 L164 37" stroke="currentColor" strokeWidth="1.75" />
                    </svg>

                    {/* Center Verification & Matching Hub */}
                    <div className="w-full max-w-[310px] rounded-xl bg-[#0B0B0C] dark:bg-white text-white dark:text-[#09090B] px-4 py-3.5 flex items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">Gen1Resume Match &amp; Check</p>
                          <p className="text-[11px] text-zinc-300 dark:text-zinc-600 truncate">
                            Tailors wording · Checks every fact
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Clean Straight Output Connector */}
                    <svg
                      viewBox="0 0 80 34"
                      className="w-16 h-8 text-[#059669] dark:text-emerald-400"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M40 0 V32"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        initial={{ pathLength: 0 }}
                        whileInView={{ pathLength: 1 }}
                        viewport={{ once: true, amount: 0.4 }}
                        transition={{ duration: 0.5, delay: 0.25, ease: EASE_OUT_EXPO }}
                      />
                      <path d="M36 27 L40 32 L44 27" stroke="currentColor" strokeWidth="1.75" />
                    </svg>

                    {/* Final Output Artifact */}
                    <div className="w-full max-w-[310px] rounded-lg border border-emerald-600/30 dark:border-emerald-400/30 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                          Tailored 1-Page PDF Resume
                        </p>
                        <p className="text-[11px] text-[#047857]/90 dark:text-emerald-200/80">
                          100% honest · Ready to send in minutes
                        </p>
                      </div>
                      <Check
                        className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  Every single bullet is tailored to what the hiring manager needs—and stays 100% grounded in the real work you can speak to with confidence.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Editorial Split: Tactile Desk Photograph + Quiet 3-Line Rhythm */}
        <section
          id="how-it-works"
          className="border-t border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#0C0C0F]"
        >
          <div className="max-w-[1220px] mx-auto px-4 sm:px-8 py-16 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
              {/* Left: Clean Editorial Studio Photograph */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6"
              >
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-black/[0.07] dark:border-white/[0.09] bg-[#EAE7DF] dark:bg-[#141417]">
                  {!editorialImgFailed ? (
                    <>
                      <img
                        src={heroLightAtelier}
                        alt="Minimalist sunlit architectural workspace with crisp archival paper"
                        width={1600}
                        height={1067}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setEditorialImgFailed(true)}
                        className="w-full h-full object-cover dark:hidden"
                      />
                      <img
                        src={heroDarkDesk}
                        alt="Minimalist obsidian architectural desk with a clean sheet of archival paper"
                        width={1600}
                        height={1067}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setEditorialImgFailed(true)}
                        className="w-full h-full object-cover hidden dark:block"
                      />
                    </>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-full h-full bg-gradient-to-br from-stone-200 to-stone-300 dark:from-zinc-900 dark:to-zinc-800"
                    />
                  )}
                </div>
              </motion.div>

              {/* Right: Unboxed Hairline Editorial Steps */}
              <div className="lg:col-span-6 space-y-6 sm:space-y-8">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    How it works
                  </p>
                  <h2 className="font-display text-3xl sm:text-[40px] font-semibold tracking-[-0.035em] leading-[1.06] [text-wrap:balance] text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Simple from first draft to final PDF.
                  </h2>
                </div>

                <ol className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
                  {[
                    {
                      num: '01',
                      title: 'Share your background once',
                      body: 'Upload your current resume or type in your past roles. Everything stays saved so you never rewrite from scratch.',
                    },
                    {
                      num: '02',
                      title: 'Paste the job you want',
                      body: 'We highlight the achievements that fit that role best—without ever making up fake skills or experience.',
                    },
                    {
                      num: '03',
                      title: 'Download and apply',
                      body: 'Review every word in plain view and save a clean, recruiter-ready one-page PDF in one click.',
                    },
                  ].map((step) => (
                    <li key={step.num} className="py-5 sm:py-6 flex items-baseline gap-4 sm:gap-6">
                      <span className="font-mono text-xs tabular-nums text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                        {step.num}
                      </span>
                      <div className="space-y-1">
                        <h3 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA]">
                          {step.title}
                        </h3>
                        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                          {step.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* Minimalist Architectural Pricing Strip */}
        <section
          id="pricing"
          className="border-t border-black/[0.07] dark:border-white/[0.08] bg-[#F9F8F4] dark:bg-[#09090B]"
        >
          <div className="max-w-[1220px] mx-auto px-4 sm:px-8 py-16 sm:py-24 space-y-10 sm:space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-2.5 max-w-xl">
                <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">Pricing</p>
                <h2 className="font-display text-3xl sm:text-[40px] font-semibold tracking-[-0.035em] leading-[1.06] [text-wrap:balance] text-[#0B0B0C] dark:text-[#FAFAFA]">
                  {PAID_PLANS_AVAILABLE
                    ? 'Start free. Upgrade only when you need more.'
                    : 'Start free on Starter. More plans coming soon.'}
                </h2>
              </div>

              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full text-sm font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer disabled:opacity-50"
              >
                <span>{signingIn ? 'Opening workspace…' : 'Get Started Free'}</span>
                <ArrowUpRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.08] dark:divide-white/[0.08]">
              {PLAN_TIER_ORDER.map((planId) => {
                const plan = DEFAULT_PLAN_CONFIGS[planId];
                const isPaidLocked = !PAID_PLANS_AVAILABLE && planId !== 'free';
                return (
                  <div key={plan.planId} className="p-6 sm:p-8 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="font-display text-lg font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                          {plan.name}
                        </h3>
                        <span className="font-mono text-xs tabular-nums text-[#047857] dark:text-emerald-400">
                          {plan.monthlyAiLimit} resumes / mo
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="font-display text-3xl font-semibold tabular-nums text-[#0B0B0C] dark:text-[#FAFAFA]">
                          ${plan.monthlyPriceUsd}
                        </span>
                        <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">/month</span>
                      </div>
                      <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                        {PLAN_DESCRIPTIONS[plan.planId] ?? plan.tagline}
                      </p>
                    </div>
                    {!PAID_PLANS_AVAILABLE && (
                      <p
                        className={`text-xs font-medium pt-3 border-t border-black/[0.06] dark:border-white/[0.08] ${
                          isPaidLocked
                            ? 'text-[#71717A] dark:text-[#A1A1AA]'
                            : 'text-[#047857] dark:text-emerald-400'
                        }`}
                      >
                        {isPaidLocked ? 'Coming soon' : 'Available now'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        {/* Restrained AEO / User FAQ Section */}
        <section
          id="faq"
          aria-label="Frequently asked questions"
          className="border-t border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#0C0C0F]"
        >
          <div className="max-w-[1220px] mx-auto px-4 sm:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">FAQ</p>
              <h2 className="font-display text-3xl sm:text-[36px] font-semibold tracking-[-0.035em] leading-[1.08] [text-wrap:balance] text-[#0B0B0C] dark:text-[#FAFAFA]">
                Clear answers before you start.
              </h2>
              <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                How Gen1Resume tailors to job descriptions, verifies every bullet, and keeps your one-page PDF ATS-ready.
              </p>
              <div className="pt-2">
                <a
                  href="/faq"
                  onClick={(e) => handleRouteLink(e, '/faq')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B0B0C] dark:text-white hover:underline"
                >
                  <span>View all FAQs</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-8 divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
              {FAQ_ITEMS.slice(0, 6).map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="py-5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <h3 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA] group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors">
                        {item.question}
                      </h3>
                      <ChevronDown
                        className={`w-4 h-4 text-[#71717A] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter variant="landing" onNavigatePath={onNavigatePath} />
    </div>
  );
};
