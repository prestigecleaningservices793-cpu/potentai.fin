import React, { useEffect } from 'react';
import { MessageSquareText, X } from 'lucide-react';
import type { AnomalyRecord, BranchRecord, CurrencyScale } from '../types/financial.ts';
import { formatCount, formatGBP, formatPercent } from '../utils/format.ts';

interface BranchDossierDrawerProps {
  branch: BranchRecord | null;
  anomalies: AnomalyRecord[];
  currencyScale: CurrencyScale;
  onClose: () => void;
  onAskAnalyst: (branchName: string) => void;
}

export const BranchDossierDrawer: React.FC<BranchDossierDrawerProps> = ({
  branch,
  anomalies,
  currencyScale,
  onClose,
  onAskAnalyst,
}) => {
  useEffect(() => {
    if (!branch) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [branch, onClose]);

  if (!branch) return null;

  const branchAnomalies = anomalies.filter(
    (a) => a.branch.toLowerCase() === branch.name.toLowerCase()
  );

  const utilPct = branch.budgetUtilisationPct;
  const barMax = Math.max(120, utilPct ?? 100);
  const fillWidthPct = utilPct !== null ? Math.min(100, Math.max(0, (utilPct / barMax) * 100)) : 0;
  const capPositionPct = (100 / barMax) * 100;

  const ledgerRows: { label: string; value: string; negative?: boolean }[] = [
    { label: 'Branch Revenue', value: formatGBP(branch.revenue, currencyScale) },
    { label: 'Revenue Budget', value: formatGBP(branch.budget, currencyScale) },
    {
      label: 'Budget Variance (£)',
      value: formatGBP(branch.variance, currencyScale, { signed: true }),
      negative: branch.variance !== null && branch.variance < 0,
    },
    {
      label: 'Budget Variance (%)',
      value: formatPercent(branch.variancePct, { signed: true }),
      negative: branch.variancePct !== null && branch.variancePct < 0,
    },
    { label: 'Cost of Goods Sold (COGS)', value: formatGBP(branch.cogs, currencyScale) },
    { label: 'Gross Profit', value: formatGBP(branch.grossProfit, currencyScale) },
    { label: 'Gross Margin', value: formatPercent(branch.grossMarginPct) },
    { label: 'Operating Expenses (OPEX)', value: formatGBP(branch.opex, currencyScale) },
    {
      label: 'Operating Profit',
      value: formatGBP(branch.operatingProfit, currencyScale),
      negative: branch.operatingProfit !== null && branch.operatingProfit < 0,
    },
    {
      label: 'Operating Margin',
      value: formatPercent(branch.operatingMarginPct),
      negative: branch.operatingMarginPct !== null && branch.operatingMarginPct < 0,
    },
    {
      label: 'YoY Growth',
      value: formatPercent(branch.growthPct, { signed: true }),
      negative: branch.growthPct !== null && branch.growthPct < 0,
    },
    { label: 'Attributed Alerts', value: formatCount(branch.alertCount) },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${branch.name} dossier`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div className="fixed inset-0 bg-[#0A0A0C]/40" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-lg bg-white border-l border-[#0A0A0C] h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E2EE] flex items-start justify-between gap-4 bg-[#FAF9FC]">
          <div>
            <div className="text-xs text-[#6D28D9] font-medium">
              {branch.id} · {branch.region}
            </div>
            <h2 className="font-display text-2xl text-[#0A0A0C] mt-1">{branch.name}</h2>
            <div className="text-xs text-[#52505A] mt-1">Branch Lead: {branch.manager}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close branch dossier"
            className="p-1.5 text-[#52505A] hover:text-[#0A0A0C] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Budget Utilisation Bar with 100% Cap Marker */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-[#0A0A0C]">Budget Utilisation</h3>
              <span className="font-mono tabular-nums text-sm font-semibold text-[#0A0A0C]">
                {formatPercent(utilPct)}
              </span>
            </div>

            <div className="relative pt-5 pb-2">
              {/* 100% Cap Marker Label */}
              <div
                style={{ left: `${capPositionPct}%` }}
                className="absolute top-0 -translate-x-1/2 text-[10px] font-mono text-[#52505A] whitespace-nowrap"
              >
                100% Cap
              </div>

              <div className="relative h-3 bg-[#FAF9FC] border border-[#E5E2EE]">
                <div
                  style={{ width: `${fillWidthPct}%` }}
                  className={`h-full transition-all ${
                    utilPct !== null && utilPct < 95 ? 'bg-[#BE123C]' : 'bg-[#6D28D9]'
                  }`}
                />
                {/* 100% Cap Vertical Marker */}
                <div
                  style={{ left: `${capPositionPct}%` }}
                  aria-hidden="true"
                  className="absolute -top-1.5 -bottom-1.5 w-[1.5px] bg-[#0A0A0C]"
                />
              </div>
            </div>
          </section>

          {/* P&L Ledger */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#0A0A0C]">Branch P&amp;L Ledger</h3>
            <div className="border-t border-[#E5E2EE] divide-y divide-[#E5E2EE]">
              {ledgerRows.map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="text-[#52505A]">{row.label}</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      row.negative ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Attributed Anomalies */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#0A0A0C]">Attributed Anomalies</h3>
              <span className="font-mono text-xs text-[#787482]">{branchAnomalies.length} records</span>
            </div>

            {branchAnomalies.length === 0 ? (
              <div className="py-4 border-t border-[#E5E2EE] text-xs text-[#787482]">
                No open or historical anomalies attributed to {branch.name}.
              </div>
            ) : (
              <div className="border-t border-[#E5E2EE] divide-y divide-[#E5E2EE]">
                {branchAnomalies.map((anm) => (
                  <div key={anm.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-mono font-semibold uppercase tracking-wide ${
                          anm.severity === 'critical'
                            ? 'text-[#BE123C]'
                            : anm.severity === 'high'
                              ? 'text-[#B45309]'
                              : 'text-[#52505A]'
                        }`}
                      >
                        {anm.severity}
                      </span>
                      <span className="font-mono text-[#787482]">
                        {anm.period} · {anm.status}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#0A0A0C]">{anm.title}</div>
                    <p className="text-xs text-[#52505A] leading-relaxed">{anm.description}</p>
                    <div className="font-mono tabular-nums text-xs text-[#BE123C]">
                      Impact: {formatGBP(anm.financialImpact, currencyScale, { signed: true })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 border-t border-[#E5E2EE] bg-[#FAF9FC]">
          <button
            type="button"
            onClick={() => onAskAnalyst(branch.name)}
            className="w-full py-2.5 px-4 bg-[#6D28D9] text-white text-xs font-medium hover:bg-[#4C1D95] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Ask AI Analyst about {branch.name}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
