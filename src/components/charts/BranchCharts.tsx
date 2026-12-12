import React, { useMemo, useState } from 'react';
import type { BranchRecord, CurrencyScale } from '../../types/financial.ts';
import { formatGBP, formatPercent } from '../../utils/format.ts';

interface BranchChartsProps {
  branches: BranchRecord[];
  selectedBranch: string;
  onSelectBranch: (branchName: string) => void;
  onOpenDossier: (branch: BranchRecord) => void;
  currencyScale: CurrencyScale;
}

type ChartView = 'budget' | 'profit' | 'quadrant';

export const BranchCharts: React.FC<BranchChartsProps> = ({
  branches,
  selectedBranch,
  onSelectBranch,
  onOpenDossier,
  currencyScale,
}) => {
  const [view, setView] = useState<ChartView>('budget');
  const [hoveredBranchId, setHoveredBranchId] = useState<string | null>(null);

  const sortedBranches = useMemo(
    () =>
      [...branches].sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity)),
    [branches]
  );

  const hoveredBranch = useMemo(
    () => sortedBranches.find((b) => b.id === hoveredBranchId) ?? null,
    [hoveredBranchId, sortedBranches]
  );

  // Efficiency Quadrant metrics
  const quadrantPoints = useMemo(() => {
    return sortedBranches.filter(
      (b): b is BranchRecord & { budgetUtilisationPct: number; operatingMarginPct: number } =>
        b.budgetUtilisationPct !== null && b.operatingMarginPct !== null
    );
  }, [sortedBranches]);

  const avgMargin = useMemo(() => {
    if (!quadrantPoints.length) return 12;
    const sum = quadrantPoints.reduce((acc, b) => acc + b.operatingMarginPct, 0);
    return Number((sum / quadrantPoints.length).toFixed(2));
  }, [quadrantPoints]);

  const renderBudgetView = () => {
    const maxVal = Math.max(
      1,
      ...sortedBranches.flatMap((b) => [b.revenue ?? 0, b.budget ?? 0])
    );

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E5E2EE] py-2 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-3 h-2.5 bg-[#6D28D9] inline-block" aria-hidden="true" />
              <span>Actual Revenue</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-3 h-2.5 bg-[#E5E2EE] border border-[#787482] inline-block" aria-hidden="true" />
              <span>Budget Target</span>
            </span>
          </div>
          {hoveredBranch && (
            <div className="font-mono tabular-nums text-xs">
              <span className="text-[#0A0A0C] font-semibold">{hoveredBranch.name}: </span>
              <span>{formatGBP(hoveredBranch.revenue, currencyScale)}</span>
              <span className="text-[#787482]"> vs </span>
              <span>{formatGBP(hoveredBranch.budget, currencyScale)}</span>
              <span
                className={`ml-2 ${
                  hoveredBranch.variance !== null && hoveredBranch.variance < 0
                    ? 'text-[#BE123C]'
                    : 'text-[#6D28D9]'
                }`}
              >
                ({formatPercent(hoveredBranch.variancePct, { signed: true })})
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-[#E5E2EE]">
          {sortedBranches.map((branch) => {
            const isSelected = selectedBranch !== 'all' && selectedBranch === branch.name;
            const revPct = branch.revenue !== null ? Math.max(0, (branch.revenue / maxVal) * 100) : 0;
            const budPct = branch.budget !== null ? Math.max(0, (branch.budget / maxVal) * 100) : 0;

            return (
              <div
                key={branch.id}
                onMouseEnter={() => setHoveredBranchId(branch.id)}
                onMouseLeave={() => setHoveredBranchId(null)}
                onClick={() => onOpenDossier(branch)}
                className={`py-2.5 px-2 -mx-2 cursor-pointer transition-colors ${
                  isSelected ? 'bg-[#FAF9FC]' : 'hover:bg-[#FAF9FC]'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className={`font-medium ${isSelected ? 'text-[#6D28D9]' : 'text-[#0A0A0C]'}`}>
                    {branch.name}
                  </span>
                  <span className="font-mono tabular-nums text-[#52505A]">
                    {formatGBP(branch.revenue, currencyScale)}
                    <span
                      className={`ml-2 ${
                        branch.variance !== null && branch.variance < 0
                          ? 'text-[#BE123C]'
                          : 'text-[#6D28D9]'
                      }`}
                    >
                      {formatPercent(branch.variancePct, { signed: true })}
                    </span>
                  </span>
                </div>
                <div className="relative h-4 bg-[#FAF9FC] border border-[#E5E2EE]">
                  <div
                    style={{ width: `${revPct}%` }}
                    className={`h-full ${
                      branch.variance !== null && branch.variance < 0
                        ? 'bg-[#0A0A0C]'
                        : 'bg-[#6D28D9]'
                    }`}
                  />
                  {branch.budget !== null && (
                    <div
                      style={{ left: `${budPct}%` }}
                      title={`Budget: ${formatGBP(branch.budget, currencyScale)}`}
                      className="absolute -top-0.5 -bottom-0.5 w-[2px] bg-[#0A0A0C]"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderProfitView = () => {
    const maxProfit = Math.max(
      1,
      ...sortedBranches.map((b) => Math.max(b.grossProfit ?? 0, b.operatingProfit ?? 0))
    );

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E5E2EE] py-2 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-3 h-2.5 bg-[#E5E2EE] border border-[#787482] inline-block" aria-hidden="true" />
              <span>Gross Profit</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-3 h-2.5 bg-[#0A0A0C] inline-block" aria-hidden="true" />
              <span>Operating Profit</span>
            </span>
          </div>
          {hoveredBranch && (
            <div className="font-mono tabular-nums text-xs">
              <span className="font-semibold text-[#0A0A0C]">{hoveredBranch.name}: </span>
              <span>Op. Profit {formatGBP(hoveredBranch.operatingProfit, currencyScale)}</span>
              <span className="text-[#6D28D9] ml-2">
                ({formatPercent(hoveredBranch.operatingMarginPct)} margin)
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-[#E5E2EE]">
          {sortedBranches.map((branch) => {
            const gpWidth =
              branch.grossProfit !== null ? Math.max(0, (branch.grossProfit / maxProfit) * 100) : 0;
            const opWidth =
              branch.operatingProfit !== null
                ? Math.max(0, (branch.operatingProfit / maxProfit) * 100)
                : 0;
            return (
              <div
                key={branch.id}
                onMouseEnter={() => setHoveredBranchId(branch.id)}
                onMouseLeave={() => setHoveredBranchId(null)}
                onClick={() => onOpenDossier(branch)}
                className="py-2.5 px-2 -mx-2 hover:bg-[#FAF9FC] cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#0A0A0C]">{branch.name}</span>
                  <span className="font-mono tabular-nums text-[#52505A]">
                    Op: {formatGBP(branch.operatingProfit, currencyScale)} ·{' '}
                    <span className="text-[#0A0A0C]">{formatPercent(branch.operatingMarginPct)}</span>
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 bg-[#FAF9FC] border border-[#E5E2EE]">
                    <div style={{ width: `${gpWidth}%` }} className="h-full bg-[#CFC9DE]" />
                  </div>
                  <div className="h-2.5 bg-[#FAF9FC] border border-[#E5E2EE]">
                    <div
                      style={{ width: `${opWidth}%` }}
                      className={`h-full ${
                        branch.operatingProfit !== null && branch.operatingProfit < 0
                          ? 'bg-[#BE123C]'
                          : 'bg-[#0A0A0C]'
                      }`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderQuadrantView = () => {
    const w = 520;
    const h = 300;
    const pad = { top: 28, right: 24, bottom: 42, left: 54 };
    const pw = w - pad.left - pad.right;
    const ph = h - pad.top - pad.bottom;

    const xVals = quadrantPoints.map((p) => p.budgetUtilisationPct);
    const yVals = quadrantPoints.map((p) => p.operatingMarginPct);
    const minX = Math.min(85, ...xVals) - 2;
    const maxX = Math.max(110, ...xVals) + 2;
    const minY = Math.min(0, ...yVals) - 1;
    const maxY = Math.max(20, ...yVals) + 2;

    const xFor = (v: number) => pad.left + ((v - minX) / (maxX - minX || 1)) * pw;
    const yFor = (v: number) => pad.top + ph - ((v - minY) / (maxY - minY || 1)) * ph;

    const capX = xFor(100);
    const avgY = yFor(avgMargin);
    const activePoint =
      hoveredBranch &&
      hoveredBranch.budgetUtilisationPct !== null &&
      hoveredBranch.operatingMarginPct !== null
        ? hoveredBranch
        : quadrantPoints.find((b) => b.name === selectedBranch) ?? quadrantPoints[0] ?? null;

    return (
      <div className="space-y-3">
        {/* Explicit Indicator Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E5E2EE] py-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span
                className="w-3 h-2.5 bg-[#6D28D9]/15 border border-[#6D28D9]/40 inline-block"
                aria-hidden="true"
              />
              <span>Optimal Zone</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#6D28D9] inline-block" aria-hidden="true" />
              <span>Above Cap &amp; Avg</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#52505A]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#BE123C] inline-block" aria-hidden="true" />
              <span>Margin / Cap Watch</span>
            </span>
          </div>

          {activePoint && (
            <div className="font-mono tabular-nums text-xs">
              <span className="font-semibold text-[#0A0A0C]">{activePoint.name}: </span>
              <span>Util {formatPercent(activePoint.budgetUtilisationPct)}</span>
              <span className="text-[#787482]"> · </span>
              <span>Op. Margin {formatPercent(activePoint.operatingMarginPct)}</span>
            </div>
          )}
        </div>

        {quadrantPoints.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-[#787482] border border-dashed border-[#E5E2EE]">
            Budget utilisation and operating margin data required for quadrant view.
          </div>
        ) : (
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto select-none">
            {/* Optimal Zone Shading (Util >= 100% and Margin >= Avg) */}
            <rect
              x={Math.max(pad.left, capX)}
              y={pad.top}
              width={Math.max(0, w - pad.right - Math.max(pad.left, capX))}
              height={Math.max(0, avgY - pad.top)}
              fill="#6D28D9"
              fillOpacity="0.07"
            />

            {/* Gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
              const yVal = minY + (maxY - minY) * frac;
              const y = yFor(yVal);
              return (
                <g key={idx}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={w - pad.right}
                    y2={y}
                    stroke="#E5E2EE"
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#787482] text-[10px] font-mono"
                  >
                    {yVal.toFixed(0)}%
                  </text>
                </g>
              );
            })}

            {/* Vertical 100% Budget Cap Line + Framed SVG Reference Placeholder */}
            <line
              x1={capX}
              y1={pad.top}
              x2={capX}
              y2={pad.top + ph}
              stroke="#0A0A0C"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <g>
              <rect
                x={Math.min(w - pad.right - 108, Math.max(pad.left, capX - 54))}
                y={6}
                width={108}
                height={18}
                fill="#FAF9FC"
                stroke="#0A0A0C"
                strokeWidth="0.8"
              />
              <text
                x={Math.min(w - pad.right - 54, Math.max(pad.left + 54, capX))}
                y={18}
                textAnchor="middle"
                className="fill-[#0A0A0C] text-[9.5px] font-mono"
              >
                Cap: 100% Budget
              </text>
            </g>

            {/* Horizontal Avg Margin Line + Framed SVG Reference Placeholder */}
            <line
              x1={pad.left}
              y1={avgY}
              x2={w - pad.right}
              y2={avgY}
              stroke="#6D28D9"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <g>
              <rect
                x={pad.left + 6}
                y={avgY - 21}
                width={104}
                height={17}
                fill="#FAF9FC"
                stroke="#6D28D9"
                strokeWidth="0.8"
              />
              <text
                x={pad.left + 58}
                y={avgY - 9}
                textAnchor="middle"
                className="fill-[#6D28D9] text-[9.5px] font-mono"
              >
                Avg Margin {avgMargin.toFixed(1)}%
              </text>
            </g>

            {/* Scatter Branch Dots (Click-to-Filter) */}
            {quadrantPoints.map((branch) => {
              const cx = xFor(branch.budgetUtilisationPct);
              const cy = yFor(branch.operatingMarginPct);
              const inOptimal =
                branch.budgetUtilisationPct >= 100 && branch.operatingMarginPct >= avgMargin;
              const isSelected = selectedBranch === branch.name;
              const isHovered = hoveredBranchId === branch.id;
              const dotColor = inOptimal
                ? '#6D28D9'
                : branch.operatingMarginPct < avgMargin && branch.budgetUtilisationPct < 100
                  ? '#BE123C'
                  : '#0A0A0C';

              return (
                <g
                  key={branch.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredBranchId(branch.id)}
                  onMouseLeave={() => setHoveredBranchId(null)}
                  onClick={() =>
                    onSelectBranch(selectedBranch === branch.name ? 'all' : branch.name)
                  }
                >
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={10}
                      fill="none"
                      stroke="#6D28D9"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered || isSelected ? 6.5 : 5}
                    fill={dotColor}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx}
                    y={cy - 9}
                    textAnchor="middle"
                    className={`text-[9.5px] font-sans ${
                      isHovered || isSelected ? 'fill-[#0A0A0C] font-semibold' : 'fill-[#52505A]'
                    }`}
                  >
                    {branch.name.replace(/^London\s+/, 'Ldn ')}
                  </text>
                </g>
              );
            })}

            {/* Axis Titles */}
            <text
              x={pad.left + pw / 2}
              y={h - 10}
              textAnchor="middle"
              className="fill-[#52505A] text-[10px] font-mono"
            >
              Budget Utilisation (%) — click dot to filter branch
            </text>
          </svg>
        )}
      </div>
    );
  };

  return (
    <section className="border border-[#E5E2EE] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-[#0A0A0C]">
            Branch Capital &amp; Margin Comparison
          </h3>
          <p className="text-xs text-[#787482] mt-0.5">
            {view === 'quadrant'
              ? 'Click any branch dot to toggle workspace filter'
              : 'Click any branch row to inspect its P&L dossier'}
          </p>
        </div>

        <div className="inline-flex border border-[#E5E2EE] p-0.5 bg-[#FAF9FC]">
          {(
            [
              { id: 'budget', label: 'Revenue vs Budget' },
              { id: 'profit', label: 'Profit Split' },
              { id: 'quadrant', label: 'Efficiency Quadrant' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                view === tab.id ? 'bg-[#0A0A0C] text-white' : 'text-[#52505A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {sortedBranches.length === 0 ? (
        <div className="h-[260px] flex items-center justify-center text-xs text-[#787482] border border-dashed border-[#E5E2EE]">
          No branch records available.
        </div>
      ) : view === 'budget' ? (
        renderBudgetView()
      ) : view === 'profit' ? (
        renderProfitView()
      ) : (
        renderQuadrantView()
      )}
    </section>
  );
};
