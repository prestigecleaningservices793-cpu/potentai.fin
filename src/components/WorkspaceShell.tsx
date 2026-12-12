import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Command,
  LogOut,
  Menu,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { CurrencyScale, DatePreset, NavPage, UserRole } from '../types/financial.ts';

interface WorkspaceShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  role: UserRole;
  onOpenCommandPalette: () => void;
  onOpenSetup: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
  // Workspace toolbar state
  showToolbar: boolean;
  datePreset: DatePreset;
  onSelectDatePreset: (preset: Exclude<DatePreset, 'custom'>) => void;
  fromDate: string;
  toDate: string;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  filteredPeriodCount: number;
  totalPeriodCount: number;
  onResetFilters: () => void;
  branches: { id: string; name: string }[];
  selectedBranch: string;
  onSelectBranch: (branchName: string) => void;
  currencyScale: CurrencyScale;
  onChangeCurrencyScale: (scale: CurrencyScale) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'branches', label: 'Branch Performance', icon: Building2 },
  { id: 'anomalies', label: 'Anomaly Centre', icon: AlertTriangle },
  { id: 'analyst', label: 'AI Analyst', icon: MessageSquareText },
];

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  branches: 'Branch Performance',
  anomalies: 'Anomaly Centre',
  analyst: 'AI Analyst',
};

const DATE_PRESETS: { id: Exclude<DatePreset, 'custom'>; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: '12m', label: '12M' },
  { id: 'ytd', label: 'YTD' },
];

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activePage,
  onNavigate,
  role,
  onOpenCommandPalette,
  onOpenSetup,
  onRefresh,
  refreshing,
  onLogout,
  showToolbar,
  datePreset,
  onSelectDatePreset,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  filteredPeriodCount,
  totalPeriodCount,
  onResetFilters,
  branches,
  selectedBranch,
  onSelectBranch,
  currencyScale,
  onChangeCurrencyScale,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const hasActiveFilter = datePreset !== 'all' || fromDate !== '' || toDate !== '' || selectedBranch !== 'all';

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between bg-[#FAF9FC] border-r border-[#E5E2EE]">
      <div>
        <div className="px-6 py-5 border-b border-[#E5E2EE] flex items-center justify-between">
          <div>
            <div className="font-display text-xl tracking-tight text-[#0A0A0C]">FinSight AI</div>
            <div className="text-[11px] text-[#787482] mt-0.5">SterlingBridge UK</div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-[#52505A] hover:text-[#0A0A0C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm transition-colors text-left cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#6D28D9] font-semibold border border-[#E5E2EE]'
                    : 'text-[#52505A] hover:text-[#0A0A0C] hover:bg-white/60 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#6D28D9]' : 'text-[#787482]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[#E5E2EE] space-y-2">
        <button
          type="button"
          onClick={() => {
            onOpenCommandPalette();
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center justify-between px-3.5 py-2 text-xs text-[#52505A] bg-white border border-[#E5E2EE] hover:border-[#0A0A0C]/40 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Command className="w-3.5 h-3.5 text-[#787482]" />
            <span>Quick Jump</span>
          </span>
          <kbd className="font-mono text-[11px] text-[#787482]">⌘K</kbd>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSetup();
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#52505A] hover:text-[#0A0A0C] hover:bg-white border border-transparent hover:border-[#E5E2EE] transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#787482]" />
          <span>Connection &amp; Setup</span>
        </button>

        <div className="pt-2 border-t border-[#E5E2EE] flex items-center justify-between px-1">
          <div className="text-xs">
            <div className="text-[#787482]">Active Role</div>
            <div className="font-medium text-[#0A0A0C] capitalize">{role}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#52505A] hover:text-[#BE123C] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#0A0A0C] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0A0A0C]/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TopBar: Clean 3-Zone Contract */}
        <header className="h-14 border-b border-[#E5E2EE] bg-white px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-[#52505A] hover:text-[#0A0A0C]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 whitespace-nowrap">
              <span className="text-[#787482] hidden sm:inline">SterlingBridge Group</span>
              <span className="text-[#E5E2EE] hidden sm:inline">/</span>
              <span className="font-medium text-[#0A0A0C] truncate">{PAGE_TITLES[activePage]}</span>
            </div>
          </div>

          <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-[#52505A]">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePage === item.id
                    ? 'border-[#6D28D9] text-[#6D28D9]'
                    : 'border-transparent hover:text-[#0A0A0C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 text-xs text-[#52505A] border border-[#E5E2EE] hover:border-[#0A0A0C]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Search</span>
              <kbd className="font-mono text-[11px] text-[#787482]">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0A0A0C] text-white hover:bg-[#4C1D95] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Syncing' : 'Sync Feed'}</span>
            </button>
          </div>
        </header>

        {/* Persistent Workspace Toolbar */}
        {showToolbar && (
          <section
            aria-label="Workspace filters"
            className="border-b border-[#E5E2EE] bg-[#FAF9FC] px-4 sm:px-8 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Date Range Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Date range presets"
                  className="inline-flex items-center border border-[#E5E2EE] bg-white p-0.5"
                >
                  {DATE_PRESETS.map((preset) => {
                    const active = datePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectDatePreset(preset.id)}
                        className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#0A0A0C] text-white'
                            : 'text-[#52505A] hover:text-[#0A0A0C]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-1.5 bg-white border border-[#E5E2EE] px-2.5 py-1 text-xs">
                  <span className="text-[#787482] shrink-0">From</span>
                  <input
                    type="date"
                    aria-label="From date"
                    value={fromDate}
                    onChange={(e) => onFromDateChange(e.target.value)}
                    className="font-mono text-xs text-[#0A0A0C] bg-transparent focus:outline-none"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 bg-white border border-[#E5E2EE] px-2.5 py-1 text-xs">
                  <span className="text-[#787482] shrink-0">To</span>
                  <input
                    type="date"
                    aria-label="To date"
                    value={toDate}
                    onChange={(e) => onToDateChange(e.target.value)}
                    className="font-mono text-xs text-[#0A0A0C] bg-transparent focus:outline-none"
                  />
                </label>

                <span className="font-mono tabular-nums text-xs text-[#52505A] px-1 whitespace-nowrap">
                  {filteredPeriodCount}/{totalPeriodCount} periods
                </span>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Branch Filter & Currency Scale */}
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 bg-white border border-[#E5E2EE] px-2.5 py-1 text-xs">
                  <span className="text-[#787482] shrink-0">Branch</span>
                  <select
                    aria-label="Filter by branch"
                    value={selectedBranch}
                    onChange={(e) => onSelectBranch(e.target.value)}
                    className="text-xs font-medium text-[#0A0A0C] bg-transparent focus:outline-none pr-1 max-w-[190px] truncate cursor-pointer"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.name}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div
                  role="group"
                  aria-label="Currency display scale"
                  className="inline-flex items-center border border-[#E5E2EE] bg-white p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => onChangeCurrencyScale('exact')}
                    className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      currencyScale === 'exact'
                        ? 'bg-[#6D28D9] text-white'
                        : 'text-[#52505A] hover:text-[#0A0A0C]'
                    }`}
                  >
                    Exact £
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCurrencyScale('compact')}
                    className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      currencyScale === 'compact'
                        ? 'bg-[#6D28D9] text-white'
                        : 'text-[#52505A] hover:text-[#0A0A0C]'
                    }`}
                  >
                    Compact
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
