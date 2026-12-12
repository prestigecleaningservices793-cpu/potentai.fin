import React, { useMemo, useState } from 'react';
import type { BranchRecord, CurrencyScale, DashboardSummary, TrendPoint } from '../../types/financial.ts';
import { computeWindowTotals } from '../../utils/dateRange.ts';
import { formatGBP, formatPercent } from '../../utils/format.ts';

interface ProfitBridgeChartProps {
  trends: TrendPoint[];
  summary: DashboardSummary;
  focusedBranch: BranchRecord | null;
  currencyScale: CurrencyScale;
}

type BridgeMode = 'window' | 'snapshot';

interface BridgeStep {
  id: string;
  label: string;
  value: number | null;
  start: number;
  end: number;
  kind: 'positive' | 'deduction' | 'subtotal';
}

export const ProfitBridgeChart: React.FC<ProfitBridgeChartProps> = ({
  trends,
  summary,
  focusedBranch,
  currencyScale,
}) => {
  const [mode, setMode] = useState<BridgeMode>('window');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const windowTotals = useMemo(() => computeWindowTotals(trends), [trends]);

  const source = useMemo(() => {
    if (mode === 'snapshot' && focusedBranch) {
      return {
        title: `${focusedBranch.name} Snapshot`,
        revenue: focusedBranch.revenue,
        cogs: focusedBranch.cogs,
        grossProfit: focusedBranch.grossProfit,
        opex: focusedBranch.opex,
        operatingProfit: focusedBranch.operatingProfit,
      };
    }
    if (mode === 'snapshot') {
      return {
        title: 'Group Snapshot',
        revenue: summary.groupRevenue,
        cogs: summary.cogs,
        grossProfit: summary.grossProfit,
        opex: summary.opex,
        operatingProfit: summary.operatingProfit,
      };
    }
    return {
      title: `Date Window (${trends.length} periods)`,
      revenue: windowTotals.revenue,
      cogs: windowTotals.cogs,
      grossProfit: windowTotals.grossProfit,
      opex: windowTotals.opex,
      operatingProfit: windowTotals.operatingProfit,
    };
  }, [focusedBranch, mode, summary, trends.length, windowTotals]);

  const steps = useMemo<BridgeStep[]>(() => {
    const rev = source.revenue ?? 0;
    const cogs = source.cogs !== null ? Math.abs(source.cogs) : null;
    const gp = source.grossProfit ?? (source.revenue !== null && cogs !== null ? rev - cogs : null);
    const opex = source.opex !== null ? Math.abs(source.opex) : null;
    const op =
      source.operatingProfit ?? (gp !== null && opex !== null ? gp - opex : null);

    return [
      {
        id: 'revenue',
        label: 'Revenue',
        value: source.revenue,
        start: 0,
        end: rev,
        kind: 'positive',
      },
      {
        id: 'cogs',
        label: '−COGS',
        value: cogs !== null ? -cogs : null,
        start: rev,
        end: gp ?? rev,
        kind: 'deduction',
      },
      {
        id: 'gross-profit',
        label: 'Gross Profit',
        value: gp,
        start: 0,
        end: gp ?? 0,
        kind: 'subtotal',
      },
      {
        id: 'opex',
        label: '−OPEX',
        value: opex !== null ? -opex : null,
        start: gp ?? 0,
        end: op ?? gp ?? 0,
        kind: 'deduction',
      },
      {
        id: 'op-profit',
        label: 'Op. Profit',
        value: op,
        start: 0,
        end: op ?? 0,
        kind: 'subtotal',
      },
    ];
  }, [source]);

  const width = 520;
  const height = 300;
  const pad = { top: 28, right: 16, bottom: 40, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = steps.flatMap((s) => [s.start, s.end, 0]);
  const minVal = Math.min(...allValues, 0);
  const maxVal = Math.max(...allValues, 1) * 1.08;

  const yFor = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal || 1);
    return pad.top + plotH - ratio * plotH;
  };

  const zeroY = yFor(0);
  const hoveredStep = steps.find((s) => s.id === hoveredId) ?? steps[steps.length - 1];
  const pctOfRev =
    hoveredStep && hoveredStep.value !== null && source.revenue && source.revenue !== 0
      ? (hoveredStep.value / source.revenue) * 100
      : null;

  return (
    <section className="border border-[#E5E2EE] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-[#0A0A0C]">P&amp;L Waterfall Bridge</h3>
          <p className="text-xs text-[#787482] mt-0.5">{source.title}</p>
        </div>

        <div className="inline-flex border border-[#E5E2EE] p-0.5 bg-[#FAF9FC]">
          <button
            type="button"
            onClick={() => setMode('window')}
            className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
              mode === 'window' ? 'bg-[#0A0A0C] text-white' : 'text-[#52505A]'
            }`}
          >
            Date Window
          </button>
          <button
            type="button"
            onClick={() => setMode('snapshot')}
            className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
              mode === 'snapshot' ? 'bg-[#0A0A0C] text-white' : 'text-[#52505A]'
            }`}
          >
            {focusedBranch ? 'Focused Branch' : 'Group Snapshot'}
          </button>
        </div>
      </div>

      {/* Indicator Legend & Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E5E2EE] py-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[#52505A]">
            <span className="w-2.5 h-2.5 bg-[#6D28D9] inline-block" aria-hidden="true" />
            <span>Revenue</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#52505A]">
            <span className="w-2.5 h-2.5 bg-[#BE123C] inline-block" aria-hidden="true" />
            <span>Cost Deduction</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#52505A]">
            <span className="w-2.5 h-2.5 bg-[#0A0A0C] inline-block" aria-hidden="true" />
            <span>Profit Subtotal</span>
          </span>
        </div>

        {hoveredStep && (
          <div className="font-mono tabular-nums text-xs">
            <span className="text-[#787482]">{hoveredStep.label}: </span>
            <span className="font-semibold text-[#0A0A0C]">
              {formatGBP(hoveredStep.value, currencyScale, {
                signed: hoveredStep.kind === 'deduction',
              })}
            </span>
            <span className="text-[#6D28D9] ml-2">
              ({formatPercent(pctOfRev)} of Rev)
            </span>
          </div>
        )}
      </div>

      {/* Waterfall SVG */}
      {source.revenue === null && source.grossProfit === null ? (
        <div className="h-[260px] flex items-center justify-center text-xs text-[#787482] border border-dashed border-[#E5E2EE]">
          Insufficient P&amp;L components to render bridge for this selection.
        </div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
          {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
            const val = minVal + (maxVal - minVal) * frac;
            const y = yFor(val);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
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
                  {formatGBP(val, 'compact')}
                </text>
              </g>
            );
          })}

          <line
            x1={pad.left}
            y1={zeroY}
            x2={width - pad.right}
            y2={zeroY}
            stroke="#0A0A0C"
            strokeWidth="1"
          />

          {steps.map((step, idx) => {
            const slotW = plotW / steps.length;
            const barW = Math.min(54, slotW * 0.58);
            const barX = pad.left + idx * slotW + (slotW - barW) / 2;
            const yTop = yFor(Math.max(step.start, step.end));
            const yBottom = yFor(Math.min(step.start, step.end));
            const barH = Math.max(2, yBottom - yTop);
            const fill =
              step.kind === 'positive'
                ? '#6D28D9'
                : step.kind === 'deduction'
                  ? '#BE123C'
                  : '#0A0A0C';
            const isHovered = hoveredId === step.id;

            const nextStep = steps[idx + 1];
            const connectorY = yFor(step.end);

            return (
              <g
                key={step.id}
                onMouseEnter={() => setHoveredId(step.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer"
              >
                {nextStep && (
                  <line
                    x1={barX + barW}
                    y1={connectorY}
                    x2={pad.left + (idx + 1) * slotW + (slotW - barW) / 2}
                    y2={connectorY}
                    stroke="#787482"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}
                <rect
                  x={barX}
                  y={yTop}
                  width={barW}
                  height={barH}
                  fill={fill}
                  opacity={hoveredId && !isHovered ? 0.55 : 1}
                />
                <text
                  x={barX + barW / 2}
                  y={yTop - 7}
                  textAnchor="middle"
                  className="fill-[#0A0A0C] text-[10px] font-mono font-medium"
                >
                  {formatGBP(step.value, 'compact', {
                    signed: step.kind === 'deduction',
                  })}
                </text>
                <text
                  x={barX + barW / 2}
                  y={height - 14}
                  textAnchor="middle"
                  className={`text-[10px] font-sans ${
                    isHovered ? 'fill-[#6D28D9] font-semibold' : 'fill-[#52505A]'
                  }`}
                >
                  {step.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </section>
  );
};
