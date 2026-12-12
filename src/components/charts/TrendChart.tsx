import React, { useMemo, useState } from 'react';
import type { CurrencyScale, TrendPoint } from '../../types/financial.ts';
import { formatGBP, formatPercent } from '../../utils/format.ts';

interface TrendChartProps {
  trends: TrendPoint[];
  currencyScale: CurrencyScale;
}

type CurveMode = 'silk' | 'linear';
type MetricMode = 'pnl' | 'margins';

interface SeriesDef {
  key: keyof TrendPoint;
  label: string;
  color: string;
  dash?: string;
}

const PNL_SERIES: SeriesDef[] = [
  { key: 'revenue', label: 'Revenue', color: '#6D28D9' },
  { key: 'grossProfit', label: 'Gross Profit', color: '#0A0A0C' },
  { key: 'operatingProfit', label: 'Op. Profit', color: '#787482' },
];

const MARGIN_SERIES: SeriesDef[] = [
  { key: 'grossMarginPct', label: 'Gross Margin %', color: '#6D28D9' },
  { key: 'operatingMarginPct', label: 'Op. Margin %', color: '#0A0A0C' },
];

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function buildLinearPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  return points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(' ');
}

export const TrendChart: React.FC<TrendChartProps> = ({ trends, currencyScale }) => {
  const [curveMode, setCurveMode] = useState<CurveMode>('silk');
  const [metricMode, setMetricMode] = useState<MetricMode>('pnl');
  const [showSma, setShowSma] = useState(true);
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  const activeSeriesList = metricMode === 'pnl' ? PNL_SERIES : MARGIN_SERIES;
  const visibleSeries = useMemo(
    () => activeSeriesList.filter((s) => !hiddenKeys[String(s.key)]),
    [activeSeriesList, hiddenKeys]
  );

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const remaining = activeSeriesList.filter((s) => !next[String(s.key)]);
      if (remaining.length === 0) return prev;
      return next;
    });
  };

  const width = 820;
  const height = 320;
  const pad = { top: 38, right: 24, bottom: 38, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minVal, maxVal, ticks } = useMemo(() => {
    const vals: number[] = [];
    for (const pt of trends) {
      for (const s of visibleSeries) {
        const v = pt[s.key];
        if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      }
    }
    if (!vals.length) {
      return { minVal: 0, maxVal: 100, ticks: [0, 25, 50, 75, 100] };
    }
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (metricMode === 'pnl' && min > 0) min = 0;
    if (min === max) {
      min = min === 0 ? 0 : min * 0.9;
      max = max === 0 ? 100 : max * 1.1;
    } else {
      const span = max - min;
      max += span * 0.08;
      if (min < 0) min -= span * 0.08;
    }
    const tickList: number[] = [];
    for (let i = 0; i <= 4; i++) {
      tickList.push(min + ((max - min) * i) / 4);
    }
    return { minVal: min, maxVal: max, ticks: tickList };
  }, [metricMode, trends, visibleSeries]);

  const xFor = (idx: number) => {
    if (trends.length <= 1) return pad.left + plotW / 2;
    return pad.left + (idx / (trends.length - 1)) * plotW;
  };

  const yFor = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal || 1);
    return pad.top + plotH - ratio * plotH;
  };

  const primarySeries = visibleSeries[0] ?? activeSeriesList[0];

  const smaPoints = useMemo(() => {
    if (!showSma || !primarySeries || trends.length < 2) return [];
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < trends.length; i++) {
      const slice = trends.slice(Math.max(0, i - 2), i + 1);
      const valid = slice
        .map((item) => item[primarySeries.key])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (valid.length) {
        const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
        pts.push({ x: xFor(i), y: yFor(avg) });
      }
    }
    return pts;
  }, [primarySeries, showSma, trends, minVal, maxVal]);

  const activeIdx =
    hoverIndex !== null && hoverIndex < trends.length
      ? hoverIndex
      : pinnedIndex !== null && pinnedIndex < trends.length
        ? pinnedIndex
        : trends.length > 0
          ? trends.length - 1
          : null;

  const activePoint = activeIdx !== null ? trends[activeIdx] : null;
  const prevPoint = activeIdx !== null && activeIdx > 0 ? trends[activeIdx - 1] : null;
  const pinnedPoint =
    pinnedIndex !== null && pinnedIndex < trends.length ? trends[pinnedIndex] : null;

  const computeMomDelta = (key: keyof TrendPoint): number | null => {
    if (!activePoint) return null;
    const baseline =
      pinnedPoint && pinnedIndex !== activeIdx ? pinnedPoint : prevPoint;
    if (!baseline) return null;
    const cur = activePoint[key];
    const prev = baseline[key];
    if (typeof cur !== 'number' || typeof prev !== 'number' || prev === 0) return null;
    if (metricMode === 'margins') {
      return cur - prev; // percentage point delta
    }
    return ((cur - prev) / Math.abs(prev)) * 100;
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!trends.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (trends.length === 1) {
      setHoverIndex(0);
      return;
    }
    const clamped = Math.max(pad.left, Math.min(width - pad.right, relX));
    const idx = Math.round(((clamped - pad.left) / plotW) * (trends.length - 1));
    setHoverIndex(Math.max(0, Math.min(trends.length - 1, idx)));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!trends.length) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const base = hoverIndex ?? pinnedIndex ?? trends.length - 1;
      setHoverIndex(Math.min(trends.length - 1, base + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const base = hoverIndex ?? pinnedIndex ?? trends.length - 1;
      setHoverIndex(Math.max(0, base - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (hoverIndex !== null) {
        e.preventDefault();
        setPinnedIndex((prev) => (prev === hoverIndex ? null : hoverIndex));
      }
    } else if (e.key === 'Escape') {
      setPinnedIndex(null);
      setHoverIndex(null);
    }
  };

  const primaryCoords = useMemo(() => {
    if (!primarySeries) return [];
    return trends
      .map((pt, i) => {
        const v = pt[primarySeries.key];
        if (typeof v !== 'number' || !Number.isFinite(v)) return null;
        return { x: xFor(i), y: yFor(v) };
      })
      .filter((pt): pt is { x: number; y: number } => pt !== null);
  }, [primarySeries, trends, minVal, maxVal]);

  const primaryAreaPath = useMemo(() => {
    if (primaryCoords.length < 2) return '';
    const baselineY = pad.top + plotH;
    const linePath =
      curveMode === 'silk' ? buildSmoothPath(primaryCoords) : buildLinearPath(primaryCoords);
    const first = primaryCoords[0];
    const last = primaryCoords[primaryCoords.length - 1];
    return `${linePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  }, [curveMode, primaryCoords, plotH]);

  return (
    <section className="border border-[#E5E2EE] bg-white p-5 sm:p-6 space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-xl text-[#0A0A0C]">Group Financial Trajectory</h3>
          <p className="text-xs text-[#787482] mt-0.5">
            Click a period to pin baseline comparison · Use ←/→ keys to step across periods
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border border-[#E5E2EE] p-0.5 bg-[#FAF9FC]">
            <button
              type="button"
              onClick={() => setMetricMode('pnl')}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                metricMode === 'pnl' ? 'bg-white text-[#0A0A0C]' : 'text-[#52505A]'
              }`}
            >
              P&amp;L (£)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('margins')}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                metricMode === 'margins' ? 'bg-white text-[#0A0A0C]' : 'text-[#52505A]'
              }`}
            >
              Margins (%)
            </button>
          </div>

          <div className="inline-flex border border-[#E5E2EE] p-0.5 bg-[#FAF9FC]">
            <button
              type="button"
              onClick={() => setCurveMode('silk')}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                curveMode === 'silk' ? 'bg-[#6D28D9] text-white' : 'text-[#52505A]'
              }`}
            >
              Silk Curve
            </button>
            <button
              type="button"
              onClick={() => setCurveMode('linear')}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                curveMode === 'linear' ? 'bg-[#6D28D9] text-white' : 'text-[#52505A]'
              }`}
            >
              Linear
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSma((prev) => !prev)}
            className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
              showSma
                ? 'border-[#6D28D9] text-[#6D28D9] bg-[#FAF9FC]'
                : 'border-[#E5E2EE] text-[#52505A] bg-white'
            }`}
          >
            3P Moving Avg
          </button>
        </div>
      </div>

      {/* Interactive Series Legend & Active Comparison Readout */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[#E5E2EE] py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {activeSeriesList.map((series) => {
            const active = !hiddenKeys[String(series.key)];
            return (
              <button
                key={String(series.key)}
                type="button"
                onClick={() => toggleSeries(String(series.key))}
                className={`inline-flex items-center gap-2 transition-opacity cursor-pointer ${
                  active ? 'opacity-100' : 'opacity-40'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: series.color }}
                  className="w-3 h-[2px] inline-block"
                />
                <span className="text-[#0A0A0C] font-medium">{series.label}</span>
              </button>
            );
          })}
          {showSma && (
            <span className="inline-flex items-center gap-2 text-[#52505A]">
              <span
                aria-hidden="true"
                className="w-3 border-t border-dashed border-[#6D28D9] inline-block"
              />
              <span>3P SMA ({primarySeries?.label})</span>
            </span>
          )}
        </div>

        {activePoint && (
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-xs">
            <span className="text-[#52505A]">
              {activePoint.period}
              {pinnedIndex !== null && (
                <span className="text-[#6D28D9] ml-1.5">
                  (Pinned: {trends[pinnedIndex]?.period})
                </span>
              )}
            </span>
            {visibleSeries.map((s) => {
              const rawVal = activePoint[s.key];
              const val = typeof rawVal === 'number' ? rawVal : null;
              const delta = computeMomDelta(s.key);
              return (
                <span key={String(s.key)} className="inline-flex items-center gap-1.5">
                  <span className="text-[#787482]">{s.label}:</span>
                  <span className="font-semibold text-[#0A0A0C]">
                    {metricMode === 'pnl' ? formatGBP(val, currencyScale) : formatPercent(val)}
                  </span>
                  {delta !== null && (
                    <span className={delta < 0 ? 'text-[#BE123C]' : 'text-[#6D28D9]'}>
                      ({delta >= 0 ? '+' : ''}
                      {delta.toFixed(1)}
                      {metricMode === 'margins' ? 'pp' : '%'})
                    </span>
                  )}
                </span>
              );
            })}
            {pinnedIndex !== null && (
              <button
                type="button"
                onClick={() => setPinnedIndex(null)}
                className="text-[#6D28D9] hover:underline font-sans cursor-pointer"
              >
                Unpin
              </button>
            )}
          </div>
        )}
      </div>

      {/* SVG Canvas */}
      {trends.length === 0 ? (
        <div className="h-[280px] flex items-center justify-center text-xs text-[#787482] border border-dashed border-[#E5E2EE]">
          No period points match the active date range.
        </div>
      ) : (
        <div
          tabIndex={0}
          onKeyDown={handleKeyDown}
          aria-label="Group financial trajectory chart. Use left and right arrow keys to inspect periods, press Enter to pin."
          className="focus:outline-none focus-visible:ring-1 focus-visible:ring-[#6D28D9]"
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none overflow-visible"
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={() => setHoverIndex(null)}
            onClick={() => {
              if (hoverIndex !== null) {
                setPinnedIndex((prev) => (prev === hoverIndex ? null : hoverIndex));
              }
            }}
          >
            <defs>
              <linearGradient id="finsight-silk-wash" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#6D28D9" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y-Axis Labels */}
            {ticks.map((tick, idx) => {
              const y = yFor(tick);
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
                    x={pad.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#787482] text-[10px] font-mono"
                  >
                    {metricMode === 'pnl' ? formatGBP(tick, 'compact') : `${tick.toFixed(1)}%`}
                  </text>
                </g>
              );
            })}

            {/* Silk Area Wash */}
            {curveMode === 'silk' && primaryAreaPath && (
              <path d={primaryAreaPath} fill="url(#finsight-silk-wash)" />
            )}

            {/* 3P Moving Average Dashed Overlay */}
            {showSma && smaPoints.length >= 2 && (
              <path
                d={curveMode === 'silk' ? buildSmoothPath(smaPoints) : buildLinearPath(smaPoints)}
                fill="none"
                stroke="#6D28D9"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.75"
              />
            )}

            {/* Data Series Lines */}
            {visibleSeries.map((series, sIdx) => {
              const coords = trends
                .map((pt, i) => {
                  const val = pt[series.key];
                  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
                  return { x: xFor(i), y: yFor(val) };
                })
                .filter((pt): pt is { x: number; y: number } => pt !== null);

              if (coords.length === 0) return null;
              const d =
                curveMode === 'silk' ? buildSmoothPath(coords) : buildLinearPath(coords);

              return (
                <g key={String(series.key)}>
                  <path
                    d={d}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={sIdx === 0 ? 2.25 : 1.75}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {coords.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={activeIdx === idx ? 4 : 2.25}
                      fill={activeIdx === idx ? series.color : '#FFFFFF'}
                      stroke={series.color}
                      strokeWidth="1.5"
                    />
                  ))}
                </g>
              );
            })}

            {/* Pinned Period Reference Line */}
            {pinnedIndex !== null && pinnedIndex < trends.length && (
              <line
                x1={xFor(pinnedIndex)}
                y1={pad.top}
                x2={xFor(pinnedIndex)}
                y2={pad.top + plotH}
                stroke="#0A0A0C"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
            )}

            {/* Hover Crosshair & Framed SVG Reference Placeholder Tag */}
            {activeIdx !== null && activePoint && (
              <g>
                <line
                  x1={xFor(activeIdx)}
                  y1={pad.top}
                  x2={xFor(activeIdx)}
                  y2={pad.top + plotH}
                  stroke="#6D28D9"
                  strokeWidth="1"
                />
                {(() => {
                  const tagText =
                    pinnedIndex === activeIdx
                      ? `Pinned · ${activePoint.period}`
                      : activePoint.period;
                  const tagWidth = Math.max(76, tagText.length * 6.8 + 16);
                  const rawX = xFor(activeIdx) - tagWidth / 2;
                  const tagX = Math.max(
                    pad.left,
                    Math.min(width - pad.right - tagWidth, rawX)
                  );
                  return (
                    <g>
                      <rect
                        x={tagX}
                        y={8}
                        width={tagWidth}
                        height={21}
                        fill="#FAF9FC"
                        stroke="#6D28D9"
                        strokeWidth="1"
                      />
                      <text
                        x={tagX + tagWidth / 2}
                        y={22}
                        textAnchor="middle"
                        className="fill-[#0A0A0C] text-[10px] font-mono font-medium"
                      >
                        {tagText}
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* X-Axis Period Labels */}
            {trends.map((pt, idx) => {
              const step = trends.length > 9 ? 2 : 1;
              if (idx % step !== 0 && idx !== trends.length - 1) return null;
              return (
                <text
                  key={pt.period + idx}
                  x={xFor(idx)}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    activeIdx === idx ? 'fill-[#6D28D9] font-semibold' : 'fill-[#787482]'
                  }`}
                >
                  {pt.period}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
};
