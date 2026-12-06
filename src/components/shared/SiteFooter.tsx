import React from 'react';
import { ArrowUpRight, Mail } from 'lucide-react';

const CREATOR_NAME = 'Arsal Temuri';
const CREATOR_EMAIL = 'arsal.temuri@gmail.com';
const CREATOR_LINKEDIN = 'https://www.linkedin.com/in/arsaltemuri/';

const LinkedInIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
  </svg>
);

export const SiteFooter: React.FC<{
  variant?: 'landing' | 'compact';
}> = ({ variant = 'landing' }) => {
  const year = new Date().getFullYear();

  if (variant === 'compact') {
    return (
      <footer className="border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] py-5 no-print">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
            <span className="font-display font-semibold text-[#0B0B0C] dark:text-[#FAFAFA]">
              Gen1Resume
            </span>
            <span aria-hidden="true">·</span>
            <span>Built by {CREATOR_NAME}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
            <a
              href={`mailto:${CREATOR_EMAIL}`}
              className="inline-flex items-center gap-1.5 hover:text-[#0B0B0C] dark:hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{CREATOR_EMAIL}</span>
            </a>
            <a
              href={CREATOR_LINKEDIN}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#0B0B0C] dark:hover:text-white transition-colors"
            >
              <LinkedInIcon className="w-3.5 h-3.5" />
              <span>LinkedIn</span>
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B0B0E]">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-8 pt-14 sm:pt-16 pb-8 sm:pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 sm:pb-12 border-b border-black/[0.07] dark:border-white/[0.08]">
          {/* Brand & Creator Identity */}
          <div className="md:col-span-5 space-y-4">
            <a
              href="#top"
              className="inline-flex items-center gap-2.5 text-[#0B0B0C] dark:text-[#FAFAFA] whitespace-nowrap"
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
                  className="stroke-white dark:stroke-[#09090B]"
                />
              </svg>
              <span className="font-display text-lg font-semibold tracking-tight">Gen1Resume</span>
            </a>

            <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] max-w-xs leading-relaxed">
              Honest one-page resumes tailored cleanly to every job—built around your real experience.
            </p>

            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] pt-1">
              Designed &amp; built by{' '}
              <span className="font-medium text-[#0B0B0C] dark:text-[#FAFAFA]">{CREATOR_NAME}</span>
            </p>
          </div>

          {/* Page Navigation Mirror */}
          <div className="md:col-span-3 space-y-3.5">
            <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">Explore</p>
            <nav aria-label="Footer navigation" className="flex flex-col items-start gap-2.5 text-sm">
              <a
                href="#resume-preview"
                className="text-[#3F3F46] hover:text-[#0B0B0C] dark:text-zinc-300 dark:hover:text-white transition-colors"
              >
                The Resume
              </a>
              <a
                href="#problem-solution"
                className="text-[#3F3F46] hover:text-[#0B0B0C] dark:text-zinc-300 dark:hover:text-white transition-colors"
              >
                Why Us
              </a>
              <a
                href="#how-it-works"
                className="text-[#3F3F46] hover:text-[#0B0B0C] dark:text-zinc-300 dark:hover:text-white transition-colors"
              >
                How it Works
              </a>
              <a
                href="#pricing"
                className="text-[#3F3F46] hover:text-[#0B0B0C] dark:text-zinc-300 dark:hover:text-white transition-colors"
              >
                Pricing
              </a>
            </nav>
          </div>

          {/* Direct Contact Details */}
          <div className="md:col-span-4 space-y-3.5">
            <p className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">Contact</p>
            <div className="space-y-2.5">
              <a
                href={`mailto:${CREATOR_EMAIL}`}
                className="group flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-[#FAF9F6] dark:bg-[#121216] px-4 py-3 text-sm text-[#0B0B0C] dark:text-[#FAFAFA] hover:border-black/25 dark:hover:border-white/25 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Mail
                    className="w-4 h-4 text-[#52525B] dark:text-zinc-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{CREATOR_EMAIL}</span>
                </span>
                <ArrowUpRight
                  className="w-4 h-4 text-[#71717A] group-hover:text-[#0B0B0C] dark:group-hover:text-white transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
                  aria-hidden="true"
                />
              </a>

              <a
                href={CREATOR_LINKEDIN}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-[#FAF9F6] dark:bg-[#121216] px-4 py-3 text-sm text-[#0B0B0C] dark:text-[#FAFAFA] hover:border-black/25 dark:hover:border-white/25 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <LinkedInIcon className="w-4 h-4 text-[#52525B] dark:text-zinc-400 shrink-0" />
                  <span className="truncate">{CREATOR_NAME} on LinkedIn</span>
                </span>
                <ArrowUpRight
                  className="w-4 h-4 text-[#71717A] group-hover:text-[#0B0B0C] dark:group-hover:text-white transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
                  aria-hidden="true"
                />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Attribution Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#71717A] dark:text-[#A1A1AA] text-center sm:text-left">
          <span>
            © {year} Gen1Resume · {CREATOR_NAME}
          </span>
          <span>Private &amp; Secure · Honest One-Page Resumes</span>
        </div>
      </div>
    </footer>
  );
};
