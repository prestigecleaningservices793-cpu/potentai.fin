import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import type { BranchRecord, CurrencyScale } from '../types/financial.ts';
import { downloadCsv, formatGBP, formatPercent } from '../utils/format.ts';

interface BranchPerformancePageProps {
  branches: BranchRecord[];
  currencyScale: CurrencyScale;
  onOpenDossier: (branch: BranchRecord) => void;
}

type SortKey =
  | 'name'
  | 'region'
  | 'revenue'
  | 'budget'
  | 'variance'
  | 'budgetUtilisationPct'
  | 'cogs'
  | 'grossProfit'
  | 'grossMarginPct'
  | 'opex'
  | 'operatingProfit'
  | 'operatingMarginPct';

const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'Branch' },
  { key: 'region', label: 'Region' },
  { key: 'revenue', label: 'Revenue', numeric: true },
  { key: 'budget', label: 'Budget', numeric: true },
  { key: 'variance', label: 'Variance', numeric: true },
  { key: 'budgetUtilisationPct', label: 'Budget Util.', numeric: true },
  { key: 'cogs', label: 'COGS', numeric: true },
  { key: 'grossProfit', label: 'Gross Profit', numeric: true },
  { key: 'grossMarginPct', label: 'Gross Margin', numeric: true },
  { key: 'opex', label: 'OPEX', numeric: true },
  { key: 'operatingProfit', label: 'Op. Profit', numeric: true },
  { key: 'operatingMarginPct', label: 'Op. Margin', numeric: true },
];

export const BranchPerformancePage: React.FC<BranchPerformancePageProps> = ({
  branches,
  currencyScale,
  onOpenDossier,
}) => {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'region' ? 'asc' : 'desc');
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? branches.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.region.toLowerCase().includes(q) ||
            b.manager.toLowerCase().includes(q)
        )
      : branches;

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;

      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const diff = Number(av) - Number(bv);
      return sortDir === 'asc' ? diff : -diff;
    });
  }, [branches, search, sortDir, sortKey]);

  const handleExportCsv = () => {
    downloadCsv(
      'sterlingbridge-branch-performance.csv',
      COLUMNS.map((c) => c.label),
      rows.map((b) => [
        b.name,
        b.region,
        b.revenue,
        b.budget,
        b.variance,
        b.budgetUtilisationPct,
        b.cogs,
        b.grossProfit,
        b.grossMarginPct,
        b.opex,
        b.operatingProfit,
        b.operatingMarginPct,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6D28D9]">Branch P&amp;L &amp; Budget Control</div>
          <h1 className="font-display text-3xl text-[#0A0A0C] mt-1">Branch Performance</h1>
          <p className="text-xs text-[#787482] mt-1">
            12-column consolidated ledger · Click any branch row to open its full dossier
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#787482] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search branch or region..."
              className="pl-8 pr-3 py-2 text-xs bg-white border border-[#E5E2EE] text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none focus:border-[#6D28D9] w-56"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#0A0A0C] text-[#0A0A0C] hover:bg-[#0A0A0C] hover:text-white disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      <div className="border border-[#E5E2EE] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1080px]">
          <thead>
            <tr className="border-b border-[#E5E2EE] bg-[#FAF9FC] text-[11px] font-medium text-[#52505A]">
              {COLUMNS.map((col) => {
                const active = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    className={`py-3 px-3 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-[#0A0A0C] cursor-pointer ${
                        active ? 'text-[#6D28D9] font-semibold' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {active &&
                        (sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3" />
                        ) : (
                          <ArrowDown className="w-3 h-3" />
                        ))}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E2EE] text-xs">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-12 text-center text-[#787482]">
                  No branches match the active search or workspace filter.
                </td>
              </tr>
            ) : (
              rows.map((branch) => {
                const negVariance = branch.variance !== null && branch.variance < 0;
                const negOpProfit = branch.operatingProfit !== null && branch.operatingProfit < 0;
                const lowUtil =
                  branch.budgetUtilisationPct !== null && branch.budgetUtilisationPct < 95;

                return (
                  <tr
                    key={branch.id}
                    onClick={() => onOpenDossier(branch)}
                    className="hover:bg-[#FAF9FC] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-3 font-medium text-[#0A0A0C] whitespace-nowrap">
                      {branch.name}
                    </td>
                    <td className="py-3 px-3 text-[#52505A] whitespace-nowrap">{branch.region}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatGBP(branch.revenue, currencyScale)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#52505A]">
                      {formatGBP(branch.budget, currencyScale)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums ${
                        negVariance ? 'text-[#BE123C]' : 'text-[#6D28D9]'
                      }`}
                    >
                      {formatGBP(branch.variance, currencyScale, { signed: true })}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums ${
                        lowUtil ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatPercent(branch.budgetUtilisationPct)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#52505A]">
                      {formatGBP(branch.cogs, currencyScale)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatGBP(branch.grossProfit, currencyScale)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#52505A]">
                      {formatPercent(branch.grossMarginPct)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#52505A]">
                      {formatGBP(branch.opex, currencyScale)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                        negOpProfit ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatGBP(branch.operatingProfit, currencyScale)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                      {formatPercent(branch.operatingMarginPct)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
