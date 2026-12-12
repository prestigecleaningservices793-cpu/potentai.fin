import React, { useMemo, useState } from 'react';
import { AlertCircle, Download, Search } from 'lucide-react';
import type { AnomalyRecord, CurrencyScale } from '../types/financial.ts';
import { downloadCsv, formatCount, formatGBP } from '../utils/format.ts';

interface AnomalyCentrePageProps {
  anomalies: AnomalyRecord[];
  groupCriticalCount: number | null;
  groupHighCount: number | null;
  currencyScale: CurrencyScale;
}

type SeverityTab = 'all' | 'critical' | 'high' | 'other';

export const AnomalyCentrePage: React.FC<AnomalyCentrePageProps> = ({
  anomalies,
  groupCriticalCount,
  groupHighCount,
  currencyScale,
}) => {
  const [severityTab, setSeverityTab] = useState<SeverityTab>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const critical = anomalies.filter((a) => a.severity === 'critical').length;
    const high = anomalies.filter((a) => a.severity === 'high').length;
    const other = anomalies.filter((a) => a.severity !== 'critical' && a.severity !== 'high').length;
    return { critical, high, other, total: anomalies.length };
  }, [anomalies]);

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return anomalies.filter((a) => {
      if (severityTab === 'critical' && a.severity !== 'critical') return false;
      if (severityTab === 'high' && a.severity !== 'high') return false;
      if (severityTab === 'other' && (a.severity === 'critical' || a.severity === 'high')) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.branch.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [anomalies, search, severityTab]);

  const handleExportCsv = () => {
    downloadCsv(
      'sterlingbridge-anomalies.csv',
      ['ID', 'Severity', 'Title', 'Branch', 'Category', 'Period', 'Financial Impact (£)', 'Status'],
      displayed.map((a) => [
        a.id,
        a.severity,
        a.title,
        a.branch,
        a.category,
        a.period,
        a.financialImpact,
        a.status,
      ])
    );
  };

  const totalDist = Math.max(1, counts.total);
  const critPct = (counts.critical / totalDist) * 100;
  const highPct = (counts.high / totalDist) * 100;
  const otherPct = (counts.other / totalDist) * 100;

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6D28D9]">Risk &amp; Variance Governance</div>
          <h1 className="font-display text-3xl text-[#0A0A0C] mt-1">Anomaly Centre</h1>
          <p className="text-xs text-[#787482] mt-1">
            Audit ledger of margin compressions, OPEX overruns, and branch variances
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={displayed.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#0A0A0C] text-[#0A0A0C] hover:bg-[#0A0A0C] hover:text-white disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </header>

      {/* Counts Ledger + Segmented Severity Distribution Bar */}
      <section className="border border-[#E5E2EE] bg-white">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2EE]">
          <div className="p-5 space-y-1">
            <div className="text-xs text-[#52505A]">Group Critical Alerts</div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#BE123C]">
              {formatCount(groupCriticalCount ?? counts.critical)}
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-[#52505A]">Group High Severity</div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#B45309]">
              {formatCount(groupHighCount ?? counts.high)}
            </div>
          </div>
          <div className="p-5 space-y-1">
            <div className="text-xs text-[#52505A]">Displayed in Active Scope</div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#0A0A0C]">
              {formatCount(displayed.length)}
            </div>
          </div>
        </div>

        <div className="border-t border-[#E5E2EE] px-5 py-4 bg-[#FAF9FC] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#0A0A0C]">Severity Distribution</span>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#52505A]">
              <span>Critical: {counts.critical}</span>
              <span>High: {counts.high}</span>
              <span>Other: {counts.other}</span>
            </div>
          </div>
          <div className="h-2.5 w-full bg-white border border-[#E5E2EE] flex overflow-hidden">
            {counts.total > 0 && (
              <>
                <div style={{ width: `${critPct}%` }} className="bg-[#BE123C] h-full" />
                <div style={{ width: `${highPct}%` }} className="bg-[#D97706] h-full" />
                <div style={{ width: `${otherPct}%` }} className="bg-[#52505A] h-full" />
              </>
            )}
          </div>
        </div>
      </section>

      {/* Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter anomalies by severity"
          className="inline-flex border border-[#E5E2EE] bg-[#FAF9FC] p-0.5"
        >
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'critical', label: `Critical (${counts.critical})` },
              { id: 'high', label: `High (${counts.high})` },
              { id: 'other', label: `Other (${counts.other})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSeverityTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                severityTab === tab.id ? 'bg-[#0A0A0C] text-white' : 'text-[#52505A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#787482] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search anomalies, branch, category..."
            className="pl-8 pr-3 py-2 text-xs bg-white border border-[#E5E2EE] text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none focus:border-[#6D28D9] w-64"
          />
        </div>
      </div>

      {/* Zero-Pill Typographic Severity Audit Table */}
      <div className="border border-[#E5E2EE] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[860px]">
          <thead>
            <tr className="border-b border-[#E5E2EE] bg-[#FAF9FC] text-[11px] font-medium text-[#52505A]">
              <th className="py-3 px-4">Severity</th>
              <th className="py-3 px-4">Anomaly</th>
              <th className="py-3 px-4">Branch</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Period</th>
              <th className="py-3 px-4 text-right">Financial Impact</th>
              <th className="py-3 px-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2EE] text-xs">
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#787482]">
                  No anomalies match the selected severity, date range, or search filter.
                </td>
              </tr>
            ) : (
              displayed.map((anm) => {
                const isCrit = anm.severity === 'critical';
                const isHigh = anm.severity === 'high';
                return (
                  <tr key={anm.id} className="hover:bg-[#FAF9FC] transition-colors align-top">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-mono font-semibold uppercase tracking-wide inline-flex items-center gap-1.5 ${
                          isCrit
                            ? 'text-[#BE123C]'
                            : isHigh
                              ? 'text-[#B45309]'
                              : 'text-[#52505A]'
                        }`}
                      >
                        {(isCrit || isHigh) && <AlertCircle className="w-3.5 h-3.5" />}
                        <span>{anm.severity}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="font-mono text-[11px] text-[#787482]">{anm.id}</div>
                      <div className="font-medium text-[#0A0A0C] mt-0.5">{anm.title}</div>
                      <p className="text-[#52505A] mt-1 leading-relaxed">{anm.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#0A0A0C] whitespace-nowrap">{anm.branch}</td>
                    <td className="py-3.5 px-4 text-[#52505A] whitespace-nowrap">{anm.category}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#52505A] whitespace-nowrap">
                      {anm.period}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap font-medium ${
                        anm.financialImpact !== null && anm.financialImpact < 0
                          ? 'text-[#BE123C]'
                          : 'text-[#0A0A0C]'
                      }`}
                    >
                      {formatGBP(anm.financialImpact, currencyScale, { signed: true })}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-[#52505A] whitespace-nowrap">
                      {anm.status}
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
