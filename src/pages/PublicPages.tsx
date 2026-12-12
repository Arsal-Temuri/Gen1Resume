import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FileText,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { SiteFooter } from '../components/shared/SiteFooter';
import {
  CREATOR_EMAIL,
  CREATOR_LINKEDIN,
  CREATOR_NAME,
  FAQ_ITEMS,
  GUIDE_ARTICLES,
  PUBLIC_ROUTES,
  getGuideByRouteId,
  type PublicRouteId,
} from '../seo/catalog';
import { DEFAULT_PLAN_CONFIGS, PAID_PLANS_AVAILABLE, PLAN_TIER_ORDER } from '../utils/rbac';

const PLAN_DESCRIPTIONS: Record<string, string> = {
  free: 'Everything you need to build and tailor clean, honest one-page resumes for your search.',
  pro: 'Designed for active job seekers applying widely, with Word (.docx) export and side-by-side version comparison.',
  enterprise: 'Built for career coaches, advisors, and high-volume applicants needing larger monthly quotas.',
};

export interface PublicPageProps {
  routeId: Exclude<PublicRouteId, 'home'> | 'not-found';
  isSignedIn: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onOpenWorkspace: () => void;
  onNavigatePath: (path: string) => void;
}

const PublicLink: React.FC<{
  href: string;
  onNavigatePath: (path: string) => void;
  className?: string;
  children: React.ReactNode;
}> = ({ href, onNavigatePath, className = '', children }) => (
  <a
    href={href}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      onNavigatePath(href);
    }}
    className={className}
  >
    {children}
  </a>
);

export const PublicHeader: React.FC<{
  activePath: string;
  isSignedIn: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onOpenWorkspace: () => void;
  onNavigatePath: (path: string) => void;
}> = ({ activePath, isSignedIn, signingIn, onSignIn, onOpenWorkspace, onNavigatePath }) => {
  const navItems = [
    { href: '/how-it-works', label: 'How it Works' },
    { href: '/ai-resume-tailoring', label: 'AI Tailoring' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/guides', label: 'Guides' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#F9F8F4]/90 dark:bg-[#09090B]/90 backdrop-blur-md">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        <PublicLink
          href="/"
          onNavigatePath={onNavigatePath}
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
        </PublicLink>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm text-[#52525B] dark:text-[#A1A1AA]"
        >
          {navItems.map((item) => {
            const active =
              activePath === item.href ||
              (item.href === '/guides' && activePath.startsWith('/guides/'));
            return (
              <PublicLink
                key={item.href}
                href={item.href}
                onNavigatePath={onNavigatePath}
                className={`transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#0B0B0C] dark:text-white font-medium'
                    : 'hover:text-[#0B0B0C] dark:hover:text-white'
                }`}
              >
                {item.label}
              </PublicLink>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="min-h-[40px] sm:min-h-0 sm:h-9 px-4 rounded-full text-xs font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0C] dark:focus-visible:ring-white focus-visible:ring-offset-2"
            >
              Open Workspace
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="min-h-[40px] sm:min-h-0 sm:h-9 px-4 rounded-full text-xs font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0C] dark:focus-visible:ring-white focus-visible:ring-offset-2"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

const FaqAccordionList: React.FC<{
  items?: typeof FAQ_ITEMS;
}> = ({ items = FAQ_ITEMS }) => {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className="py-5">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
            >
              <span className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA] group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors">
                {item.question}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#71717A] shrink-0 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <p className="mt-3 text-sm sm:text-[15px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed max-w-3xl">
                {item.answer}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const PublicPageView: React.FC<PublicPageProps> = ({
  routeId,
  isSignedIn,
  signingIn,
  onSignIn,
  onOpenWorkspace,
  onNavigatePath,
}) => {
  const activePath = routeId === 'not-found' ? '' : PUBLIC_ROUTES[routeId].path;
  const primaryAction = isSignedIn ? onOpenWorkspace : onSignIn;
  const primaryCtaLabel = isSignedIn
    ? 'Open My Workspace'
    : signingIn
      ? 'Opening workspace…'
      : 'Start Free on Starter';

  const renderPrimaryCtaBand = () => (
    <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div className="space-y-2 max-w-xl">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#0B0B0C] dark:text-[#FAFAFA]">
          Ready to tailor your next one-page resume?
        </h2>
        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Start free on the Starter plan ({DEFAULT_PLAN_CONFIGS.free.monthlyAiLimit} tailored resumes/month) with full two-pass factual verification and clean ATS vector PDF export.
        </p>
      </div>
      <button
        type="button"
        onClick={primaryAction}
        disabled={!isSignedIn && signingIn}
        className="group inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-full text-sm font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
      >
        <span>{primaryCtaLabel}</span>
        <ArrowRight
          className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </button>
    </section>
  );

  if (routeId === 'not-found') {
    return (
      <div className="min-h-screen flex flex-col bg-[#F9F8F4] text-[#0B0B0C] dark:bg-[#09090B] dark:text-[#FAFAFA]">
        <PublicHeader
          activePath=""
          isSignedIn={isSignedIn}
          signingIn={signingIn}
          onSignIn={onSignIn}
          onOpenWorkspace={onOpenWorkspace}
          onNavigatePath={onNavigatePath}
        />
        <main className="flex-1 max-w-[920px] w-full mx-auto px-4 sm:px-8 py-20 sm:py-28 space-y-8">
          <div className="space-y-4">
            <p className="font-mono text-xs text-[#71717A] dark:text-[#A1A1AA]">404 · Not Found</p>
            <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.06]">
              This page doesn&apos;t exist.
            </h1>
            <p className="text-sm sm:text-base text-[#52525B] dark:text-[#A1A1AA] max-w-xl leading-relaxed">
              The link may be outdated or mistyped. Return to the Gen1Resume homepage or explore how our fact-verified resume tailoring works.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PublicLink
              href="/"
              onNavigatePath={onNavigatePath}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Homepage</span>
            </PublicLink>
            <PublicLink
              href="/guides"
              onNavigatePath={onNavigatePath}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-full text-sm font-medium border border-black/[0.12] dark:border-white/[0.14] hover:border-black/30 dark:hover:border-white/30 transition-colors"
            >
              <span>Browse Guides</span>
            </PublicLink>
          </div>
        </main>
        <SiteFooter variant="landing" onNavigatePath={onNavigatePath} />
      </div>
    );
  }

  const meta = PUBLIC_ROUTES[routeId];
  const guide = getGuideByRouteId(routeId);

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F4] text-[#0B0B0C] dark:bg-[#09090B] dark:text-[#FAFAFA]">
      <PublicHeader
        activePath={activePath}
        isSignedIn={isSignedIn}
        signingIn={signingIn}
        onSignIn={onSignIn}
        onOpenWorkspace={onOpenWorkspace}
        onNavigatePath={onNavigatePath}
      />

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-12 sm:space-y-16">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
          <ol className="flex flex-wrap items-center gap-2">
            {meta.breadcrumbs.map((crumb, idx) => {
              const isLast = idx === meta.breadcrumbs.length - 1;
              return (
                <li key={crumb.path} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">/</span>}
                  {isLast ? (
                    <span className="text-[#0B0B0C] dark:text-[#FAFAFA] font-medium">
                      {crumb.name}
                    </span>
                  ) : (
                    <PublicLink
                      href={crumb.path}
                      onNavigatePath={onNavigatePath}
                      className="hover:text-[#0B0B0C] dark:hover:text-white transition-colors"
                    >
                      {crumb.name}
                    </PublicLink>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Page Hero */}
        <header className="space-y-4 max-w-3xl">
          <p className="text-xs font-medium text-[#047857] dark:text-emerald-400">{meta.eyebrow}</p>
          <h1 className="font-display text-3xl sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06] [text-wrap:balance]">
            {meta.h1}
          </h1>
          <p className="text-base sm:text-lg text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            {meta.lead}
          </p>
        </header>

        {/* ROUTE-SPECIFIC CONTENT */}
        {routeId === 'ai-resume-tailoring' && (
          <div className="space-y-12">
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: FileText,
                  title: 'Master Profile Vault',
                  body: 'Upload your existing PDF resume (up to 10 MB) or paste text once. Every experience bullet, project, skill, and credential gets a deterministic Fact ID (EXP-1-B1, PRJ-1-B1, SKL-01) and waits for your approval.',
                },
                {
                  icon: SlidersHorizontal,
                  title: 'Pass 1: Grounded Tailoring',
                  body: 'Paste any job description and optional focus directive. Gen1Resume selects and frames only your approved career facts to fit a crisp 1-page layout, citing the exact source Fact IDs behind every line.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Pass 2: Independent Fact Audit',
                  body: 'A separate verification pass checks every generated bullet against your approved facts and labels each claim Verified, Paraphrased, or Unsupported—so you can edit inline with 30-step undo/redo.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 space-y-3"
                >
                  <card.icon
                    className="w-5 h-5 text-[#047857] dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-lg font-semibold tracking-tight">{card.title}</h2>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    {card.body}
                  </p>
                </div>
              ))}
            </section>

            <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Built for real job searches across every stage
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                <p>
                  <strong className="text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Students &amp; fresh graduates:
                  </strong>{' '}
                  Balance coursework, internships, and technical projects cleanly onto one page without losing your best metrics.
                </p>
                <p>
                  <strong className="text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Software engineers &amp; builders:
                  </strong>{' '}
                  Keep technical stacks, numbers, and system outcomes exact—never fabricated or inflated by unconstrained prompts.
                </p>
                <p>
                  <strong className="text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Career changers:
                  </strong>{' '}
                  Highlight genuinely transferable accomplishments from your real history for a new target title.
                </p>
                <p>
                  <strong className="text-[#0B0B0C] dark:text-[#FAFAFA]">
                    Multi-role applicants:
                  </strong>{' '}
                  Save immutable cloud snapshots per company and track each version from Draft through Applied, Interviewing, and Offer.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap gap-4 text-sm font-medium">
                <PublicLink
                  href="/ats-resume-optimization"
                  onNavigatePath={onNavigatePath}
                  className="inline-flex items-center gap-1.5 text-[#047857] dark:text-emerald-400 hover:underline"
                >
                  <span>Explore ATS Optimization</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </PublicLink>
                <PublicLink
                  href="/how-it-works"
                  onNavigatePath={onNavigatePath}
                  className="inline-flex items-center gap-1.5 text-[#0B0B0C] dark:text-white hover:underline"
                >
                  <span>Read How Two-Pass Verification Works</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </PublicLink>
              </div>
            </section>

            {renderPrimaryCtaBand()}
          </div>
        )}

        {routeId === 'ats-resume-optimization' && (
          <div className="space-y-12">
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-8 space-y-3">
                <FileCheck2
                  className="w-5 h-5 text-[#047857] dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Selectable-Text, Single-Column 1-Page Vector PDF
                </h2>
                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  Applicant Tracking Systems struggle with multi-column sidebars, decorative graphics, and screenshot PDFs. Gen1Resume generates a direct vector PDF (US Letter, 1 page) with clean top-to-bottom reading order, standard section headers, and crisp selectable text.
                </p>
              </div>

              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-8 space-y-3">
                <CheckCircle2
                  className="w-5 h-5 text-[#047857] dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Transparent Weighted Job-Description Match Score
                </h2>
                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  See exactly which required skills and responsibilities from the job description match your approved facts—and which keywords are genuinely missing—so you optimize honestly without fake keyword stuffing.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Live 1-Page Fit Check &amp; Clean Export Formats
              </h2>
              <ul className="space-y-3 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                {[
                  'Live US Letter 1-page density measurement before you download so bullets never awkwardly spill onto a second page.',
                  'Clean ATS Preview toggle lets you inspect the exact single-column document without audit overlays.',
                  'Download selectable 1-page PDF, Plain Text, and clean semantic HTML on the free Starter plan.',
                  'Native OpenXML Word (.docx) export and side-by-side Version Diff Comparison are included in the upcoming Pro and Enterprise plans.',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check
                      className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <PublicLink
                  href="/guides/ats-resume-parsing-one-page-pdf"
                  onNavigatePath={onNavigatePath}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#047857] dark:text-emerald-400 hover:underline"
                >
                  <span>Read our full guide on how ATS parsers read PDFs</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </PublicLink>
              </div>
            </section>

            {renderPrimaryCtaBand()}
          </div>
        )}

        {routeId === 'how-it-works' && (
          <div className="space-y-12">
            <ol className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
              {[
                {
                  num: '01',
                  title: 'Import or enter your background into your Master Profile Vault',
                  body: 'Upload an existing PDF resume (validated server-side up to 10 MB) or paste raw text, or load the built-in CS Graduate sample profile to explore first. You can safely merge new facts into an existing profile without overwriting previously approved entries.',
                },
                {
                  num: '02',
                  title: 'Approve your atomic career facts (Human-in-the-Loop)',
                  body: 'Every extracted experience bullet, project bullet, education record, skill, and credential receives a deterministic Fact ID (EXP-1-B1, PRJ-1-B1, EDU-1, SKL-01, CRD-01) and starts as Pending. Only facts you explicitly approve ever enter AI tailoring.',
                },
                {
                  num: '03',
                  title: 'Paste the target job description (Pass 1 Grounded Tailoring)',
                  body: 'Gen1Resume strips private contact fields (personal email and phone number) before sending your approved Fact IDs and the job description for Pass 1 tailoring. Every generated bullet cites its source Fact IDs and targets a 1-page budget.',
                },
                {
                  num: '04',
                  title: 'Inspect the independent factual audit (Pass 2 Verification)',
                  body: 'Pass 2 independently checks every generated claim against your approved snapshot and classifies it as Verified, Paraphrased, or Unsupported, reinforced by deterministic client-side citation checks. Edit any line directly with 30-step Undo/Redo.',
                },
                {
                  num: '05',
                  title: 'Export a crisp 1-page ATS PDF and save version history',
                  body: 'Verify the live 1-page fit indicator, switch to Clean ATS Preview, export your selectable-text vector PDF, and keep an immutable cloud snapshot with application status tracking (Draft, Applied, Interviewing, Offer).',
                },
              ].map((step) => (
                <li key={step.num} className="py-7 flex items-baseline gap-5 sm:gap-8">
                  <span className="font-mono text-xs tabular-nums text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                    {step.num}
                  </span>
                  <div className="space-y-2">
                    <h2 className="font-display text-xl font-semibold tracking-tight">
                      {step.title}
                    </h2>
                    <p className="text-sm sm:text-[15px] text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            {renderPrimaryCtaBand()}
          </div>
        )}

        {routeId === 'pricing' && (
          <div className="space-y-12">
            <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.08] dark:divide-white/[0.08]">
              {PLAN_TIER_ORDER.map((planId) => {
                const plan = DEFAULT_PLAN_CONFIGS[planId];
                const isLocked = !PAID_PLANS_AVAILABLE && planId !== 'free';
                const features = [
                  `${plan.monthlyAiLimit} tailored resumes / month`,
                  `Up to ${plan.maxSavedVersions} saved cloud versions`,
                  'Two-pass factual verification audit',
                  'Selectable 1-page ATS vector PDF, TXT & HTML',
                  plan.allowDocxExport ? 'OpenXML Word (.docx) export' : 'Master Profile Vault & JSON backups',
                  plan.allowVersionCompare
                    ? 'Side-by-side Version Diff Comparison'
                    : 'Weighted Job-Description Match Score',
                ];

                return (
                  <div key={plan.planId} className="p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="font-display text-xl font-semibold">{plan.name}</h2>
                        <span className="font-mono text-xs tabular-nums text-[#047857] dark:text-emerald-400">
                          {plan.monthlyAiLimit} / mo
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="font-display text-4xl font-semibold tabular-nums">
                          ${plan.monthlyPriceUsd}
                        </span>
                        <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">/month</span>
                      </div>
                      <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                        {PLAN_DESCRIPTIONS[plan.planId] ?? plan.tagline}
                      </p>
                      <ul className="space-y-2.5 pt-2 text-xs sm:text-sm text-[#3F3F46] dark:text-zinc-300">
                        {features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check
                              className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                      {isLocked ? (
                        <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                          Coming soon — all users currently start on Starter
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={primaryAction}
                          disabled={!isSignedIn && signingIn}
                          className="w-full h-10 px-4 rounded-full text-xs font-medium bg-[#0B0B0C] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B] dark:hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {primaryCtaLabel}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="space-y-5">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Pricing questions
              </h2>
              <FaqAccordionList
                items={FAQ_ITEMS.filter(
                  (f) => f.category === 'plans' || f.id === 'formats-upload-export' || f.id === 'privacy-pii'
                )}
              />
            </section>
          </div>
        )}

        {routeId === 'faq' && (
          <div className="space-y-12">
            <FaqAccordionList items={FAQ_ITEMS} />
            {renderPrimaryCtaBand()}
          </div>
        )}

        {routeId === 'about' && (
          <div className="space-y-10 max-w-3xl">
            <section className="space-y-4 text-sm sm:text-base text-[#3F3F46] dark:text-zinc-300 leading-relaxed">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA]">
                Why Gen1Resume exists
              </h2>
              <p>
                Applying for jobs today puts candidates in an unfair bind: sending one generic resume gets filtered out, rewriting your resume manually for every posting takes hours, and handing your resume to an unconstrained AI tool risks fabricated claims that fall apart in interviews.
              </p>
              <p>
                Gen1Resume was designed and built independently by <strong>{CREATOR_NAME}</strong> around a simple rule: AI should help organize, select, and clarify your real accomplishments—never invent them. Every feature in the platform, from deterministic Fact IDs to the two-pass verification audit and selectable single-column 1-page PDF generator, serves that standard.
              </p>
            </section>

            <section className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 sm:p-8 space-y-5">
              <h2 className="font-display text-xl font-semibold tracking-tight">
                Direct Contact
              </h2>
              <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                Questions, bug reports, feedback, or partnership inquiries go straight to the builder.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={`mailto:${CREATOR_EMAIL}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-[#FAF9F6] dark:bg-[#16161A] px-4 py-3 text-sm font-medium hover:border-black/25 dark:hover:border-white/25 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Mail className="w-4 h-4 text-[#52525B] dark:text-zinc-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{CREATOR_EMAIL}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
                </a>
                <a
                  href={CREATOR_LINKEDIN}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-[#FAF9F6] dark:bg-[#16161A] px-4 py-3 text-sm font-medium hover:border-black/25 dark:hover:border-white/25 transition-colors"
                >
                  <span className="truncate">{CREATOR_NAME} on LinkedIn</span>
                  <ArrowUpRight className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
                </a>
              </div>
            </section>

            {renderPrimaryCtaBand()}
          </div>
        )}

        {routeId === 'privacy' && (
          <article className="space-y-8 max-w-3xl text-sm sm:text-[15px] text-[#3F3F46] dark:text-zinc-300 leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                1. Data We Collect
              </h2>
              <p>
                Gen1Resume is an independent web application operated by {CREATOR_NAME}. When you sign in with Google, we receive and store your Google account identifier, verified email address, display name, and profile photo URL to authenticate your workspace. Inside the app, we store the Master Profile facts, contact header details, and saved tailored resume snapshots that you choose to create or import.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                2. Private Cloud Storage &amp; Access Controls
              </h2>
              <p>
                Your Master Profile Vault and Version History snapshots are stored in Google Cloud Firestore scoped strictly to your authenticated user ID, protected by Firestore security rules and Google Firebase Authentication. We do not sell, rent, or publish your personal resume data.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                3. How AI Extraction, Tailoring &amp; Auditing Work
              </h2>
              <p>
                Resume extraction, Pass 1 tailoring, and Pass 2 factual auditing are executed through our server-side Google Gemini API routes. Only career facts you explicitly mark as <strong>Approved</strong> (plus the job description you paste) are sent for tailoring and verification. Private personal contact fields—specifically your email address and phone number—are stripped from AI tailoring payloads.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                4. Backups, Control &amp; Data Deletion
              </h2>
              <p>
                You can export a complete JSON backup of your workspace or permanently clear your Master Profile, Version History, and preferences at any time from the <strong>Settings</strong> page after signing in. For account deletion or privacy requests, email{' '}
                <a href={`mailto:${CREATOR_EMAIL}`} className="underline text-[#0B0B0C] dark:text-white">
                  {CREATOR_EMAIL}
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {routeId === 'terms' && (
          <article className="space-y-8 max-w-3xl text-sm sm:text-[15px] text-[#3F3F46] dark:text-zinc-300 leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                1. Using Gen1Resume
              </h2>
              <p>
                Gen1Resume is operated as an independent software product by {CREATOR_NAME}. By signing in with a verified Google account and using Gen1Resume, you agree to use the service lawfully and not attempt to bypass usage quotas, abuse API endpoints, or submit malicious files.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                2. Ownership of Your Content
              </h2>
              <p>
                You retain full ownership of all career history, resume files, text, and exported PDF, text, HTML, or JSON documents you create in Gen1Resume.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                3. AI Assistance &amp; Your Final Review
              </h2>
              <p>
                Gen1Resume uses human-in-the-loop fact approval and a two-pass verification audit specifically to minimize AI inaccuracies. However, automated systems can still make mistakes, and you remain solely responsible for reviewing and confirming the accuracy of every resume before submitting it to employers. Gen1Resume does not guarantee interviews or job offers.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                4. Plans, Limits &amp; Availability
              </h2>
              <p>
                The Starter plan currently provides {DEFAULT_PLAN_CONFIGS.free.monthlyAiLimit} free tailored resumes per month. Pro and Enterprise tiers are displayed as upcoming plans and are not yet open for purchase. We may update usage limits or service features as the product evolves.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
                5. Contact
              </h2>
              <p>
                Questions regarding these terms may be sent to{' '}
                <a href={`mailto:${CREATOR_EMAIL}`} className="underline text-[#0B0B0C] dark:text-white">
                  {CREATOR_EMAIL}
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {routeId === 'guides' && (
          <div className="space-y-12">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {GUIDE_ARTICLES.map((article) => (
                <article
                  key={article.slug}
                  className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#111113] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
                      <span className="font-medium text-[#047857] dark:text-emerald-400">
                        {article.category}
                      </span>
                      <span className="font-mono">{article.readingTime}</span>
                    </div>
                    <h2 className="font-display text-xl font-semibold tracking-tight leading-snug">
                      <PublicLink
                        href={article.path}
                        onNavigatePath={onNavigatePath}
                        className="hover:underline"
                      >
                        {article.title}
                      </PublicLink>
                    </h2>
                    <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                      {article.summary}
                    </p>
                  </div>
                  <PublicLink
                    href={article.path}
                    onNavigatePath={onNavigatePath}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B0B0C] dark:text-white hover:underline"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Read Guide</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </PublicLink>
                </article>
              ))}
            </div>
            {renderPrimaryCtaBand()}
          </div>
        )}

        {guide && (
          <div className="space-y-12">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71717A] dark:text-[#A1A1AA] pb-6 border-b border-black/[0.08] dark:border-white/[0.08]">
              <span>By {CREATOR_NAME}</span>
              <span aria-hidden="true">·</span>
              <span>{guide.readingTime}</span>
              <span aria-hidden="true">·</span>
              <span>Updated {guide.updatedAt}</span>
            </div>

            <article className="space-y-10 max-w-3xl">
              {guide.sections.map((section) => (
                <section key={section.heading} className="space-y-4">
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0B0B0C] dark:text-[#FAFAFA]">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className="text-sm sm:text-base text-[#3F3F46] dark:text-zinc-300 leading-relaxed"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="space-y-2.5 pt-1 text-sm sm:text-base text-[#3F3F46] dark:text-zinc-300">
                      {section.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2.5">
                          <Check
                            className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0 mt-1"
                            aria-hidden="true"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </article>

            <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <PublicLink
                href="/guides"
                onNavigatePath={onNavigatePath}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#52525B] hover:text-[#0B0B0C] dark:text-[#A1A1AA] dark:hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>All Guides</span>
              </PublicLink>
              <PublicLink
                href="/ai-resume-tailoring"
                onNavigatePath={onNavigatePath}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#047857] dark:text-emerald-400 hover:underline"
              >
                <span>See how Gen1Resume tailors resumes</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </PublicLink>
            </div>

            {renderPrimaryCtaBand()}
          </div>
        )}
      </main>

      <SiteFooter variant="landing" onNavigatePath={onNavigatePath} />
    </div>
  );
};
