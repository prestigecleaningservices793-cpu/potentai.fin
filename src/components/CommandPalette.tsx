import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import type { BranchRecord, CurrencyScale, DatePreset, NavPage } from '../types/financial.ts';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  branches: BranchRecord[];
  currencyScale: CurrencyScale;
  onNavigate: (page: NavPage) => void;
  onSelectBranch: (branchName: string) => void;
  onSelectDatePreset: (preset: Exclude<DatePreset, 'custom'>) => void;
  onToggleCurrencyScale: () => void;
  onOpenSetup: () => void;
  onOpenBranchDossier: (branch: BranchRecord) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  branches,
  currencyScale,
  onNavigate,
  onSelectBranch,
  onSelectDatePreset,
  onToggleCurrencyScale,
  onOpenSetup,
  onOpenBranchDossier,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigation',
        label: 'Go to Overview',
        hint: 'Group ledger & trajectory',
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-branches',
        group: 'Navigation',
        label: 'Go to Branch Performance',
        hint: '12-column P&L table',
        run: () => onNavigate('branches'),
      },
      {
        id: 'nav-anomalies',
        group: 'Navigation',
        label: 'Go to Anomaly Centre',
        hint: 'Variance & severity audit',
        run: () => onNavigate('anomalies'),
      },
      {
        id: 'nav-analyst',
        group: 'Navigation',
        label: 'Go to AI Analyst',
        hint: 'Natural-language inquiries',
        run: () => onNavigate('analyst'),
      },
      {
        id: 'scale-toggle',
        group: 'Display',
        label: `Switch currency scale to ${currencyScale === 'exact' ? 'Compact (£K / £M)' : 'Exact £'}`,
        hint: 'Toggle formatting',
        run: onToggleCurrencyScale,
      },
      {
        id: 'date-all',
        group: 'Date Range',
        label: 'Date Preset: All Periods',
        hint: 'Clear date window',
        run: () => onSelectDatePreset('all'),
      },
      {
        id: 'date-3m',
        group: 'Date Range',
        label: 'Date Preset: Last 3 Months (3M)',
        hint: 'Filter window',
        run: () => onSelectDatePreset('3m'),
      },
      {
        id: 'date-6m',
        group: 'Date Range',
        label: 'Date Preset: Last 6 Months (6M)',
        hint: 'Filter window',
        run: () => onSelectDatePreset('6m'),
      },
      {
        id: 'date-12m',
        group: 'Date Range',
        label: 'Date Preset: Last 12 Months (12M)',
        hint: 'Filter window',
        run: () => onSelectDatePreset('12m'),
      },
      {
        id: 'date-ytd',
        group: 'Date Range',
        label: 'Date Preset: Year to Date (YTD)',
        hint: 'Filter window',
        run: () => onSelectDatePreset('ytd'),
      },
      {
        id: 'branch-all',
        group: 'Branch Filter',
        label: 'Filter Branch: All Branches',
        hint: 'Reset branch scope',
        run: () => onSelectBranch('all'),
      },
      {
        id: 'open-setup',
        group: 'System',
        label: 'Open Connection & Setup',
        hint: 'Webhook readiness flags',
        run: onOpenSetup,
      },
    ];

    for (const branch of branches) {
      base.push({
        id: `branch-filter-${branch.id}`,
        group: 'Branch Filter',
        label: `Filter by ${branch.name}`,
        hint: branch.region,
        run: () => onSelectBranch(branch.name),
      });
      base.push({
        id: `branch-dossier-${branch.id}`,
        group: 'Branch Dossier',
        label: `Open Dossier: ${branch.name}`,
        hint: branch.manager,
        run: () => onOpenBranchDossier(branch),
      });
    }

    return base;
  }, [
    branches,
    currencyScale,
    onNavigate,
    onOpenBranchDossier,
    onOpenSetup,
    onSelectBranch,
    onSelectDatePreset,
    onToggleCurrencyScale,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 14);
    return commands
      .filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(q) ||
          cmd.group.toLowerCase().includes(q) ||
          cmd.hint.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
      return;
    }
    if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].run();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
    >
      <div className="fixed inset-0 bg-[#0A0A0C]/45" onClick={onClose} aria-hidden="true" />
      <div
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-xl bg-white border border-[#0A0A0C] shadow-xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E5E2EE]">
          <Search className="w-4 h-4 text-[#787482] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, filter branch, apply date preset, or toggle £ scale..."
            className="w-full text-sm text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-[#787482] hover:text-[#0A0A0C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto divide-y divide-[#E5E2EE]">
          {filtered.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#787482]">
              No matching commands for “{query}”.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[#FAF9FC]' : 'bg-white hover:bg-[#FAF9FC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#6D28D9] font-medium">{item.group}</div>
                    <div className="text-sm text-[#0A0A0C] truncate">{item.label}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-[#787482] font-mono">{item.hint}</span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 ${selected ? 'text-[#6D28D9]' : 'text-[#E5E2EE]'}`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#FAF9FC] border-t border-[#E5E2EE] flex items-center justify-between text-[11px] text-[#787482] font-mono">
          <span>↑↓ Navigate · Enter Execute</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
};
