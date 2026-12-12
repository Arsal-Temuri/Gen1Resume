import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  CreditCard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ProfileStats } from '../../hooks/useMasterProfile';
import type { ThemePreference } from '../../types/history';
import type { EffectiveEntitlements, UserAccountRecord } from '../../types/rbac';
import { ROLE_LABELS } from '../../utils/rbac';
import { IconButton } from '../shared/ui';

export type AppPage =
  | 'dashboard'
  | 'profile'
  | 'studio'
  | 'history'
  | 'plans'
  | 'account'
  | 'settings'
  | 'admin';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const BASE_NAV_ITEMS: ReadonlyArray<{ id: AppPage; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'profile', label: 'Master Profile' },
  { id: 'studio', label: 'Tailoring Studio' },
  { id: 'history', label: 'Version History' },
  { id: 'plans', label: 'Plans' },
] as const;

export const TopNav: React.FC<{
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  profileStats: ProfileStats;
  theme: ThemePreference;
  onToggleTheme: () => void;
  account: UserAccountRecord;
  entitlements: EffectiveEntitlements;
  onSignOut: () => void;
}> = ({
  activePage,
  onNavigate,
  profileStats,
  theme,
  onToggleTheme,
  account,
  entitlements,
  onSignOut,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [account.photoURL]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const navItems = entitlements.canAccessAdminConsole
    ? [...BASE_NAV_ITEMS, { id: 'admin' as AppPage, label: 'Admin' }]
    : BASE_NAV_ITEMS;

  const handleSelect = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
  };

  const initials = (account.displayName || account.email || 'U')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isAccountAreaActive = activePage === 'account' || activePage === 'settings';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E4E4E7] dark:border-[#27272A] bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-md no-print">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="inline-flex items-center gap-2.5 text-[#09090B] dark:text-[#FAFAFA] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-md"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="5"
              className="fill-[#09090B] dark:fill-[#FAFAFA]"
            />
            <path
              d="M7.5 12.5L10.5 15.5L16.5 8.5"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-white dark:stroke-[#09090B]"
            />
          </svg>
          <span className="font-display text-[16px] font-semibold tracking-tight">Gen1Resume</span>
        </button>

        {/* Zone 2: Clean single-line navigation links with fluid sliding active indicator */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5">
          {navItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelect(item.id)}
                className={`relative px-3 h-14 inline-flex items-center gap-1.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                  active
                    ? 'text-[#09090B] dark:text-[#FAFAFA]'
                    : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                }`}
              >
                {item.id === 'admin' && <Shield className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{item.label}</span>
                {active && (
                  <motion.span
                    layoutId="top-nav-active-underline"
                    transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                    aria-hidden="true"
                    className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#09090B] dark:bg-[#FAFAFA]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quota meter + Theme + Account dropdown + Mobile trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('plans')}
            title={`Plan: ${entitlements.activePlan.name} · Role: ${ROLE_LABELS[account.role]} · ${entitlements.remainingQuota} tailored resumes remaining this month`}
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#18181B] text-xs hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            <span className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
              {entitlements.activePlan.name}
            </span>
            <span className="text-[#71717A] dark:text-[#A1A1AA]" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                entitlements.remainingQuota === 0
                  ? 'text-[#DC2626] dark:text-red-400 font-semibold'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              {entitlements.effectiveUsage}/{entitlements.effectiveLimit} resumes
            </span>
            {account.role !== 'member' && (
              <>
                <span className="text-[#71717A] dark:text-[#A1A1AA]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wide text-[#09090B] dark:text-[#FAFAFA] font-semibold">
                  {ROLE_LABELS[account.role]}
                </span>
              </>
            )}
          </button>

          <IconButton
            label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            onClick={onToggleTheme}
            size="sm"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </IconButton>

          {/* Desktop Account Menu (Profile, Settings, Plans, Sign out) */}
          <div
            ref={accountMenuRef}
            className="relative hidden md:block pl-2 border-l border-[#E4E4E7] dark:border-[#27272A]"
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen((open) => !open)}
              className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                accountMenuOpen || isAccountAreaActive
                  ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#FAFAFA] dark:bg-[#18181B]'
                  : 'border-transparent hover:border-[#E4E4E7] dark:hover:border-[#27272A] hover:bg-[#FAFAFA] dark:hover:bg-[#18181B]'
              }`}
              title={`${account.displayName || account.email} — Profile & Settings`}
            >
              {account.photoURL && !avatarFailed ? (
                <img
                  src={account.photoURL}
                  alt={account.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-7 h-7 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/10"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#09090B] text-white dark:bg-[#FAFAFA] dark:text-[#09090B] text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                  {initials}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#71717A] dark:text-[#A1A1AA] transition-transform duration-150 ${
                  accountMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {accountMenuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  className="absolute right-0 mt-2 w-60 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#121214] shadow-lg shadow-black/[0.08] dark:shadow-black/40 py-1.5 z-50 origin-top-right"
                >
                  <div className="px-3.5 py-2.5 border-b border-[#E4E4E7] dark:border-[#27272A]">
                    <p className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                      {account.displayName || 'Gen1Resume User'}
                    </p>
                    <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] truncate">
                      {account.email}
                    </p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelect('account')}
                      className={`w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activePage === 'account'
                          ? 'bg-[#FAFAFA] dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA]'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#FAFAFA] dark:hover:bg-[#18181B] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Account Profile</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelect('settings')}
                      className={`w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activePage === 'settings'
                          ? 'bg-[#FAFAFA] dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA]'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#FAFAFA] dark:hover:bg-[#18181B] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelect('plans')}
                      className={`w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activePage === 'plans'
                          ? 'bg-[#FAFAFA] dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA]'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#FAFAFA] dark:hover:bg-[#18181B] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Plans & Usage</span>
                    </button>

                    {entitlements.canAccessAdminConsole && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelect('admin')}
                        className={`w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          activePage === 'admin'
                            ? 'bg-[#FAFAFA] dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA]'
                            : 'text-[#52525B] dark:text-[#A1A1AA] hover:bg-[#FAFAFA] dark:hover:bg-[#18181B] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Admin Console</span>
                      </button>
                    )}
                  </div>

                  <div className="pt-1 border-t border-[#E4E4E7] dark:border-[#27272A]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#DC2626] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="lg:hidden">
            <IconButton
              label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              size="sm"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </IconButton>
          </div>
        </div>
      </div>

      {/* Smooth Mobile navigation drawer */}
      <AnimatePresence initial={false}>
        {mobileMenuOpen && (
          <motion.nav
            key="mobile-nav"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="lg:hidden border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] px-4 py-2 space-y-1"
          >
            {navItems.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelect(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'bg-[#FAFAFA] text-[#09090B] border border-[#E4E4E7] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:border-[#27272A]'
                      : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {item.id === 'admin' && <Shield className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="pt-1 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-1">
              <button
                type="button"
                aria-current={activePage === 'account' ? 'page' : undefined}
                onClick={() => handleSelect('account')}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                  activePage === 'account'
                    ? 'bg-[#FAFAFA] text-[#09090B] border border-[#E4E4E7] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:border-[#27272A]'
                    : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                }`}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Account Profile</span>
              </button>
              <button
                type="button"
                aria-current={activePage === 'settings' ? 'page' : undefined}
                onClick={() => handleSelect('settings')}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                  activePage === 'settings'
                    ? 'bg-[#FAFAFA] text-[#09090B] border border-[#E4E4E7] dark:bg-[#18181B] dark:text-[#FAFAFA] dark:border-[#27272A]'
                    : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Settings</span>
              </button>
            </div>

            <div className="px-3 py-2.5 text-xs text-[#71717A] dark:text-[#A1A1AA] border-t border-[#E4E4E7] dark:border-[#27272A] mt-1 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-[#09090B] dark:text-[#FAFAFA] truncate">
                  {account.email}
                </p>
                <p className="font-mono tabular-nums text-[11px]">
                  {entitlements.activePlan.name} · {ROLE_LABELS[account.role]} ·{' '}
                  {entitlements.effectiveUsage}/{entitlements.effectiveLimit} resumes ·{' '}
                  {profileStats.approvedFacts} approved facts
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
};
