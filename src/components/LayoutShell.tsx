import { useState, type ReactNode } from 'react';
import {
  ClipboardCheck,
  DatabaseBackup,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Package,
} from 'lucide-react';
import { HOTEL_LOGO_URL, HOTEL_NAME } from '../lib/branding.ts';
import type { AuthUser } from '../types.ts';

export type AppTab = 'dashboard' | 'weekly-entry' | 'master-list' | 'reports' | 'backup';

interface LayoutShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: AuthUser;
  onSignOut: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; mobileLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Overview', icon: LayoutDashboard },
  { id: 'weekly-entry', label: 'Weekly Count', mobileLabel: 'Count', icon: ClipboardCheck },
  { id: 'master-list', label: 'Master List', mobileLabel: 'Items', icon: Package },
  { id: 'reports', label: 'Reports', mobileLabel: 'Reports', icon: FileSpreadsheet },
  { id: 'backup', label: 'Export & Backup', mobileLabel: 'Backup', icon: DatabaseBackup },
];

export function LayoutShell({
  activeTab,
  onSelectTab,
  user,
  onSignOut,
  children,
}: LayoutShellProps) {
  const [logoError, setLogoError] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex flex-col">
      {/* Desktop & Mobile Top Header (3-zone contract on desktop, compact 48px on mobile) */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark + Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="inline-flex items-center gap-2.5 text-sm sm:text-base font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]/30 rounded"
          >
            {!logoError && (
              <img
                src={HOTEL_LOGO_URL}
                alt={`${HOTEL_NAME} logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-7 h-7 md:w-8 md:h-8 rounded object-contain border border-slate-200 bg-white shrink-0"
              />
            )}
            <span className="truncate max-w-[180px] sm:max-w-none">{HOTEL_NAME}</span>
          </button>

          {/* Zone 2: 5 clean single-line text nav links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0B1F3A]'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0B1F3A] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action / Account Sign Out */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline text-xs text-slate-500 whitespace-nowrap">
              {user.displayName}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 min-h-[36px] md:min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-[#0B1F3A] border border-slate-200 hover:border-slate-300 bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (56px height, within 15% mobile sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[#0B1F3A]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
