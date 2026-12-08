import { Share2, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView, HomeTab } from '../types';

export const HIRU_LOGO_SRC = '/src/assets/images/hiru_stydy_logo_1796664554429.jpg';

interface NavbarProps {
  view: AppView;
  activeHomeTab: HomeTab;
  enrolledCount: number;
  downloadsCount: number;
  onNavigate: (view: AppView) => void;
  onOpenShare: () => void;
}

export function Navbar({
  view,
  activeHomeTab,
  enrolledCount,
  downloadsCount,
  onNavigate,
  onOpenShare,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; active: boolean; action: () => void }[] = [
    {
      label: 'Latest Batches',
      active: view.name === 'home' && activeHomeTab === 'latest',
      action: () => onNavigate({ name: 'home', tab: 'latest' }),
    },
    {
      label: enrolledCount > 0 ? `Enrolled (${enrolledCount})` : 'My Enrolled',
      active: view.name === 'home' && activeHomeTab === 'enrolled',
      action: () => onNavigate({ name: 'home', tab: 'enrolled' }),
    },
    {
      label: 'Old Batches',
      active: view.name === 'home' && activeHomeTab === 'old',
      action: () => onNavigate({ name: 'home', tab: 'old' }),
    },
    {
      label: downloadsCount > 0 ? `Downloads (${downloadsCount})` : 'Downloads',
      active: view.name === 'home' && activeHomeTab === 'downloads',
      action: () => onNavigate({ name: 'home', tab: 'downloads' }),
    },
    {
      label: 'Database',
      active: view.name === 'access',
      action: () => onNavigate({ name: 'access' }),
    },
  ];

  return (
    <header className="hiru-nav sticky top-0 z-40 w-full">
      <div className="mx-auto flex h-16 w-full max-w-[92rem] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home', tab: 'latest' })}
          className="flex shrink-0 items-center gap-3 text-left whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 rounded-lg"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-black">
            <img
              src={HIRU_LOGO_SRC}
              alt="HIRU STYDY Logo"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            HIRU <span className="text-zinc-400">STYDY</span>
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                item.active
                  ? 'text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {item.label}
              {item.active && (
                <span className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-white" />
              )}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Share Portal</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle menu"
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0b0b0e] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setMobileOpen(false);
                }}
                className={`flex h-11 items-center rounded-lg px-3 text-left text-sm font-medium transition-colors ${
                  item.active
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
