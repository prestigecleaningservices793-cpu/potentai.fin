import React, { useMemo } from 'react';
import { AlertCircle, ArrowUpRight, Clock } from 'lucide-react';
import type {
  AnomalyRecord,
  BranchRecord,
  CurrencyScale,
  DashboardPayload,
  NavPage,
  TrendPoint,
} from '../types/financial.ts';
import { computeWindowTotals } from '../utils/dateRange.ts';
import {
  formatCount,
  formatDateTime,
  formatGBP,
  formatPercent,
  isDataStale,
} from '../utils/format.ts';
import { BranchCharts } from './charts/BranchCharts.tsx';
import { ProfitBridgeChart } from './charts/ProfitBridgeChart.tsx';
import { TrendChart } from './charts/TrendChart.tsx';

interface OverviewPageProps {
  payload: DashboardPayload;
  filteredTrends: TrendPoint[];
  filteredBranches: BranchRecord[];
  filteredAnomalies: AnomalyRecord[];
  selectedBranch: string;
  onSelectBranch: (branchName: string) => void;
  fromDate: string;
  toDate: string;
  currencyScale: CurrencyScale;
  isOfflineSample: boolean;
  onRetryLive: () => void;
  onOpenSetup: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenDossier: (branch: BranchRecord) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  payload,
  filteredTrends,
  filteredBranches,
  filteredAnomalies,
  selectedBranch,
  onSelectBranch,
  fromDate,
  toDate,
  currencyScale,
  isOfflineSample,
  onRetryLive,
  onOpenSetup,
  onNavigate,
  onOpenDossier,
}) => {
  const { meta, summary, branches } = payload;
  const stale = isDataStale(meta.generatedAt);

  const focusedBranchObj = useMemo(
    () =>
      selectedBranch !== 'all'
        ? branches.find((b) => b.name === selectedBranch) ?? null
        : null,
    [branches, selectedBranch]
  );

  const windowTotals = useMemo(() => computeWindowTotals(filteredTrends), [filteredTrends]);

  const activeWindowLabel =
    fromDate || toDate
      ? `${fromDate || 'Start'} → ${toDate || 'Latest'}`
      : filteredTrends.length > 0
        ? `${filteredTrends[0].period} – ${filteredTrends[filteredTrends.length - 1].period}`
        : 'All Periods';

  const headlineMetrics = [
    {
      label: 'Group Revenue',
      value: formatGBP(summary.groupRevenue, currencyScale),
      sub: `Growth ${formatPercent(summary.revenueGrowthPct, { signed: true })}`,
      negative: summary.groupRevenue !== null && summary.groupRevenue < 0,
    },
    {
      label: 'Gross Profit',
      value: formatGBP(summary.grossProfit, currencyScale),
      sub: `Margin ${formatPercent(summary.grossMarginPct)}`,
      negative: summary.grossProfit !== null && summary.grossProfit < 0,
    },
    {
      label: 'Operating Profit',
      value: formatGBP(summary.operatingProfit, currencyScale),
      sub: `Margin ${formatPercent(summary.operatingMarginPct)}`,
      negative: summary.operatingProfit !== null && summary.operatingProfit < 0,
    },
    {
      label: 'Critical Alerts',
      value: formatCount(summary.criticalAlerts),
      sub: `${formatCount(summary.highAlerts)} high severity`,
      negative: summary.criticalAlerts !== null && summary.criticalAlerts > 0,
    },
  ];

  const secondaryStrip = [
    { label: 'COGS', value: formatGBP(summary.cogs, currencyScale) },
    { label: 'OPEX', value: formatGBP(summary.opex, currencyScale) },
    { label: 'Gross Margin', value: formatPercent(summary.grossMarginPct) },
    { label: 'Operating Margin', value: formatPercent(summary.operatingMarginPct) },
    {
      label: 'Revenue Growth',
      value: formatPercent(summary.revenueGrowthPct, { signed: true }),
      negative: summary.revenueGrowthPct !== null && summary.revenueGrowthPct < 0,
    },
    {
      label: 'High Severity Alerts',
      value: formatCount(summary.highAlerts),
      amber: summary.highAlerts !== null && summary.highAlerts > 0,
    },
  ];

  const budgetKpis = useMemo(() => {
    const validBudgets = branches.map((b) => b.budget).filter((v): v is number => v !== null);
    const totalBudget = validBudgets.length ? validBudgets.reduce((a, b) => a + b, 0) : null;

    const validRevs = branches.map((b) => b.revenue).filter((v): v is number => v !== null);
    const totalBranchRev = validRevs.length
      ? validRevs.reduce((a, b) => a + b, 0)
      : summary.groupRevenue;

    const validVars = branches.map((b) => b.variance).filter((v): v is number => v !== null);
    const budgetVariance = validVars.length
      ? validVars.reduce((a, b) => a + b, 0)
      : totalBranchRev !== null && totalBudget !== null
        ? totalBranchRev - totalBudget
        : null;

    const budgetUtilisation =
      totalBranchRev !== null && totalBudget !== null && totalBudget !== 0
        ? (totalBranchRev / totalBudget) * 100
        : null;

    return {
      totalBudget,
      budgetVariance,
      budgetUtilisation,
      branchCount: branches.length,
    };
  }, [branches, summary.groupRevenue]);

  return (
    <div className="space-y-8">
      {/* Editorial Masthead */}
      <header className="border-b border-[#E5E2EE] pb-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#6D28D9]">
              {meta.companyName} · Executive Ledger
            </div>
            <h1 className="font-display text-3xl sm:text-4xl text-[#0A0A0C] tracking-tight">
              Group Financial Command Centre
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52505A] font-mono">
            <span>{meta.reportingMonth}</span>
            <span aria-hidden="true">·</span>
            <span>Currency: {meta.currency} (£)</span>
            <span aria-hidden="true">·</span>
            <span>Generated: {formatDateTime(meta.generatedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Window: {activeWindowLabel}</span>
          </div>
        </div>

        {isOfflineSample && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#FAF9FC] border border-[#E5E2EE] text-xs">
            <div className="text-[#52505A]">
              <span className="font-semibold text-[#0A0A0C]">Offline Reference Preview</span>
              <span className="mx-2 text-[#E5E2EE]">|</span>
              <span>
                Displaying SterlingBridge UK reference KPIs because{' '}
                <span className="font-mono text-[#0A0A0C]">N8N_DASHBOARD_URL</span> is not
                configured yet.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenSetup}
                className="text-[#6D28D9] font-medium hover:underline cursor-pointer"
              >
                Setup &amp; Webhook Schema
              </button>
              <button
                type="button"
                onClick={onRetryLive}
                className="px-3 py-1 bg-[#0A0A0C] text-white font-medium hover:bg-[#4C1D95] transition-colors cursor-pointer"
              >
                Check Live Feed
              </button>
            </div>
          </div>
        )}

        {stale && !isOfflineSample && (
          <div
            role="status"
            className="flex items-center gap-2.5 px-4 py-2.5 border border-[#B45309]/40 bg-[#B45309]/5 text-xs text-[#B45309]"
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              Telemetry Warning: Snapshot timestamp ({formatDateTime(meta.generatedAt)}) is more
              than 24 hours old. Run Sync Feed to verify fresh n8n output.
            </span>
          </div>
        )}
      </header>

      {/* 4-Column Headline Ledger */}
      <section aria-label="Headline financial metrics" className="border border-[#E5E2EE] bg-white">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE]">
          {headlineMetrics.map((item) => (
            <div key={item.label} className="p-5 sm:p-6 space-y-2">
              <div className="text-xs font-medium text-[#52505A]">{item.label}</div>
              <div
                className={`font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight ${
                  item.negative ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                }`}
              >
                {item.value}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#787482]">{item.sub}</div>
            </div>
          ))}
        </div>

        {/* 6-Column Secondary Strip */}
        <div className="border-t border-[#E5E2EE] bg-[#FAF9FC] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE]">
          {secondaryStrip.map((item) => (
            <div key={item.label} className="px-5 py-3.5 space-y-1">
              <div className="text-[11px] text-[#787482]">{item.label}</div>
              <div
                className={`font-mono tabular-nums text-sm font-semibold ${
                  item.negative
                    ? 'text-[#BE123C]'
                    : item.amber
                      ? 'text-[#B45309]'
                      : 'text-[#0A0A0C]'
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>

        {/* 4-Column Group Budget & Footprint Strip */}
        <div className="border-t border-[#E5E2EE] bg-white grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE]">
          <div className="px-5 py-3.5 space-y-1">
            <div className="text-[11px] text-[#787482]">Group Budget Target</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-[#0A0A0C]">
              {formatGBP(budgetKpis.totalBudget, currencyScale)}
            </div>
          </div>
          <div className="px-5 py-3.5 space-y-1">
            <div className="text-[11px] text-[#787482]">Group Budget Variance</div>
            <div
              className={`font-mono tabular-nums text-sm font-semibold ${
                budgetKpis.budgetVariance !== null && budgetKpis.budgetVariance < 0
                  ? 'text-[#BE123C]'
                  : 'text-[#6D28D9]'
              }`}
            >
              {formatGBP(budgetKpis.budgetVariance, currencyScale, { signed: true })}
            </div>
          </div>
          <div className="px-5 py-3.5 space-y-1">
            <div className="text-[11px] text-[#787482]">Budget Utilisation</div>
            <div
              className={`font-mono tabular-nums text-sm font-semibold ${
                budgetKpis.budgetUtilisation !== null && budgetKpis.budgetUtilisation < 95
                  ? 'text-[#BE123C]'
                  : 'text-[#0A0A0C]'
              }`}
            >
              {formatPercent(budgetKpis.budgetUtilisation)}
            </div>
          </div>
          <div className="px-5 py-3.5 space-y-1">
            <div className="text-[11px] text-[#787482]">Reporting Branches</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-[#0A0A0C]">
              {formatCount(budgetKpis.branchCount)}
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Date Window Totals Summary Strip */}
      <section
        aria-label="Date window summary"
        className="border border-[#E5E2EE] bg-white px-5 py-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div className="text-xs font-semibold text-[#0A0A0C]">
            Active Date Window Totals ({filteredTrends.length} periods)
          </div>
          <div className="text-xs font-mono text-[#787482]">{activeWindowLabel}</div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-3 border-t border-[#E5E2EE]">
          <div>
            <div className="text-[11px] text-[#787482]">Window Revenue</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#0A0A0C] mt-0.5">
              {formatGBP(windowTotals.revenue, currencyScale)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#787482]">Window Op. Profit</div>
            <div
              className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                windowTotals.operatingProfit !== null && windowTotals.operatingProfit < 0
                  ? 'text-[#BE123C]'
                  : 'text-[#0A0A0C]'
              }`}
            >
              {formatGBP(windowTotals.operatingProfit, currencyScale)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#787482]">Window Op. Margin</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#0A0A0C] mt-0.5">
              {formatPercent(windowTotals.operatingMarginPct)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#787482]">Range Revenue Delta</div>
            <div
              className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                windowTotals.rangeDeltaPct !== null && windowTotals.rangeDeltaPct < 0
                  ? 'text-[#BE123C]'
                  : 'text-[#6D28D9]'
              }`}
            >
              {formatPercent(windowTotals.rangeDeltaPct, { signed: true })}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#787482]">Peak Period</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#0A0A0C] mt-0.5 truncate">
              {windowTotals.peakPeriod
                ? `${windowTotals.peakPeriod} (${formatGBP(windowTotals.peakRevenue, 'compact')})`
                : 'N/A'}
            </div>
          </div>
        </div>
      </section>

      {/* Group Financial Trajectory */}
      <TrendChart trends={filteredTrends} currencyScale={currencyScale} />

      {/* P&L Bridge & Branch Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <ProfitBridgeChart
          trends={filteredTrends}
          summary={summary}
          focusedBranch={focusedBranchObj}
          currencyScale={currencyScale}
        />
        <BranchCharts
          branches={branches}
          selectedBranch={selectedBranch}
          onSelectBranch={onSelectBranch}
          onOpenDossier={onOpenDossier}
          currencyScale={currencyScale}
        />
      </div>

      {/* Preview Ledgers: Anomaly Feed + Branch Performance Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Anomaly Feed Preview */}
        <section className="xl:col-span-5 border border-[#E5E2EE] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E2EE] pb-3">
            <div>
              <h3 className="font-display text-xl text-[#0A0A0C]">Anomaly Feed</h3>
              <p className="text-xs text-[#787482] mt-0.5">
                {filteredAnomalies.length} alerts in active scope
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('anomalies')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] cursor-pointer whitespace-nowrap"
            >
              <span>All Anomalies</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredAnomalies.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#787482]">
              No anomalies recorded for the current branch or date window.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E2EE]">
              {filteredAnomalies.slice(0, 5).map((anm) => (
                <div key={anm.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-mono font-semibold uppercase tracking-wide inline-flex items-center gap-1 ${
                        anm.severity === 'critical'
                          ? 'text-[#BE123C]'
                          : anm.severity === 'high'
                            ? 'text-[#B45309]'
                            : 'text-[#52505A]'
                      }`}
                    >
                      {(anm.severity === 'critical' || anm.severity === 'high') && (
                        <AlertCircle className="w-3 h-3" />
                      )}
                      <span>{anm.severity}</span>
                    </span>
                    <span className="font-mono text-[#787482]">
                      {anm.branch} · {anm.period}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[#0A0A0C]">{anm.title}</div>
                  <div className="font-mono tabular-nums text-xs text-[#52505A]">
                    Impact:{' '}
                    <span
                      className={
                        anm.financialImpact !== null && anm.financialImpact < 0
                          ? 'text-[#BE123C]'
                          : 'text-[#0A0A0C]'
                      }
                    >
                      {formatGBP(anm.financialImpact, currencyScale, { signed: true })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Branch Performance Ledger Preview */}
        <section className="xl:col-span-7 border border-[#E5E2EE] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E2EE] pb-3">
            <div>
              <h3 className="font-display text-xl text-[#0A0A0C]">Branch Performance Ledger</h3>
              <p className="text-xs text-[#787482] mt-0.5">
                Click any branch row to inspect its P&amp;L dossier
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#4C1D95] cursor-pointer whitespace-nowrap"
            >
              <span>Full 12-Col Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E2EE] text-[11px] font-medium text-[#787482]">
                  <th className="py-2.5 pr-3">Branch</th>
                  <th className="py-2.5 px-3 text-right">Revenue</th>
                  <th className="py-2.5 px-3 text-right">Variance</th>
                  <th className="py-2.5 px-3 text-right">Op. Profit</th>
                  <th className="py-2.5 pl-3 text-right">Op. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2EE] text-xs">
                {filteredBranches.map((branch) => {
                  const negVar = branch.variance !== null && branch.variance < 0;
                  return (
                    <tr
                      key={branch.id}
                      onClick={() => onOpenDossier(branch)}
                      className="hover:bg-[#FAF9FC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#0A0A0C]">{branch.name}</div>
                        <div className="text-[11px] text-[#787482]">{branch.region}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                        {formatGBP(branch.revenue, currencyScale)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          negVar ? 'text-[#BE123C]' : 'text-[#6D28D9]'
                        }`}
                      >
                        {formatGBP(branch.variance, currencyScale, { signed: true })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                        {formatGBP(branch.operatingProfit, currencyScale)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#0A0A0C]">
                        {formatPercent(branch.operatingMarginPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
