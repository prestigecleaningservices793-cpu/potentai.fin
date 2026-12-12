import type { AnomalyRecord, DatePreset, TrendPoint } from '../types/financial.ts';

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function makeMonthSpan(year: number, monthIndex: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
  return { start, end };
}

function makeQuarterSpan(year: number, quarter: number): { start: Date; end: Date } {
  const startMonth = (quarter - 1) * 3;
  const start = new Date(Date.UTC(year, startMonth, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, startMonth + 3, 0, 23, 59, 59, 999));
  return { start, end };
}

function normalizeYear(rawYear: number): number {
  return rawYear < 100 ? 2000 + rawYear : rawYear;
}

export function parsePeriodBounds(label: string | null | undefined): { start: Date; end: Date } | null {
  if (!label || typeof label !== 'string') return null;
  const trimmed = label.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD
  const isoDayMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDayMatch) {
    const y = Number(isoDayMatch[1]);
    const m = Number(isoDayMatch[2]) - 1;
    const d = Number(isoDayMatch[3]);
    const start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));
    return { start, end };
  }

  // YYYY-MM
  const isoMonthMatch = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (isoMonthMatch) {
    const y = Number(isoMonthMatch[1]);
    const m = Number(isoMonthMatch[2]) - 1;
    if (m >= 0 && m <= 11) return makeMonthSpan(y, m);
  }

  // Q1 2026 or 2026-Q1 or 2026 Q1
  const quarterFirst = trimmed.match(/^Q([1-4])[\s\-/]*(\d{2,4})$/i);
  if (quarterFirst) {
    return makeQuarterSpan(normalizeYear(Number(quarterFirst[2])), Number(quarterFirst[1]));
  }
  const yearFirstQuarter = trimmed.match(/^(\d{4})[\s\-/]*Q([1-4])$/i);
  if (yearFirstQuarter) {
    return makeQuarterSpan(Number(yearFirstQuarter[1]), Number(yearFirstQuarter[2]));
  }

  // Jan 2026, January 2026, Jan-26
  const monthYear = trimmed.match(/^([A-Za-z]+)[\s\-/,]+(\d{2,4})$/);
  if (monthYear) {
    const m = MONTH_MAP[monthYear[1].toLowerCase()];
    if (m !== undefined) {
      return makeMonthSpan(normalizeYear(Number(monthYear[2])), m);
    }
  }

  // 2026 Jan
  const yearMonthText = trimmed.match(/^(\d{4})[\s\-/,]+([A-Za-z]+)$/);
  if (yearMonthText) {
    const m = MONTH_MAP[yearMonthText[2].toLowerCase()];
    if (m !== undefined) {
      return makeMonthSpan(Number(yearMonthText[1]), m);
    }
  }

  // Fallback ISO timestamp
  const ts = Date.parse(trimmed);
  if (!Number.isNaN(ts)) {
    const dt = new Date(ts);
    const start = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 0, 0, 0, 0));
    const end = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), 23, 59, 59, 999));
    return { start, end };
  }

  return null;
}

export function formatInputDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computePresetDateRange(
  trends: TrendPoint[],
  preset: Exclude<DatePreset, 'custom'>
): { from: string; to: string } {
  if (preset === 'all') {
    return { from: '', to: '' };
  }

  const parsedEnds = trends
    .map((t) => parsePeriodBounds(t.period)?.end)
    .filter((d): d is Date => d !== undefined && d !== null)
    .sort((a, b) => a.getTime() - b.getTime());

  const anchorEnd = parsedEnds.length ? parsedEnds[parsedEnds.length - 1] : new Date();
  const to = formatInputDate(anchorEnd);

  if (preset === 'ytd') {
    const ytdStart = new Date(Date.UTC(anchorEnd.getUTCFullYear(), 0, 1));
    return { from: formatInputDate(ytdStart), to };
  }

  const monthsBack = preset === '3m' ? 3 : preset === '6m' ? 6 : 12;
  const fromDate = new Date(
    Date.UTC(anchorEnd.getUTCFullYear(), anchorEnd.getUTCMonth() - (monthsBack - 1), 1)
  );
  return { from: formatInputDate(fromDate), to };
}

function overlapsDateBounds(
  periodBounds: { start: Date; end: Date } | null,
  fromStr: string,
  toStr: string
): boolean {
  if (!fromStr && !toStr) return true;
  if (!periodBounds) return true;

  if (fromStr) {
    const fromMs = Date.parse(`${fromStr}T00:00:00.000Z`);
    if (!Number.isNaN(fromMs) && periodBounds.end.getTime() < fromMs) {
      return false;
    }
  }

  if (toStr) {
    const toMs = Date.parse(`${toStr}T23:59:59.999Z`);
    if (!Number.isNaN(toMs) && periodBounds.start.getTime() > toMs) {
      return false;
    }
  }

  return true;
}

export function filterTrendsByRange(trends: TrendPoint[], fromStr: string, toStr: string): TrendPoint[] {
  if (!fromStr && !toStr) return trends;
  return trends.filter((point) => overlapsDateBounds(parsePeriodBounds(point.period), fromStr, toStr));
}

export function filterAnomaliesByRange(
  anomalies: AnomalyRecord[],
  fromStr: string,
  toStr: string
): AnomalyRecord[] {
  if (!fromStr && !toStr) return anomalies;
  return anomalies.filter((item) => {
    const bounds = parsePeriodBounds(item.period) ?? parsePeriodBounds(item.detectedAt);
    return overlapsDateBounds(bounds, fromStr, toStr);
  });
}

export interface WindowTotals {
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  operatingProfit: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  rangeDeltaPct: number | null;
  peakPeriod: string | null;
  peakRevenue: number | null;
}

function sumNullable(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  return valid.reduce((acc, n) => acc + n, 0);
}

export function computeWindowTotals(trends: TrendPoint[]): WindowTotals {
  if (!trends.length) {
    return {
      revenue: null,
      cogs: null,
      grossProfit: null,
      opex: null,
      operatingProfit: null,
      grossMarginPct: null,
      operatingMarginPct: null,
      rangeDeltaPct: null,
      peakPeriod: null,
      peakRevenue: null,
    };
  }

  const revenue = sumNullable(trends.map((t) => t.revenue));
  const cogs = sumNullable(trends.map((t) => t.cogs));
  const grossProfitRaw = sumNullable(trends.map((t) => t.grossProfit));
  const grossProfit =
    grossProfitRaw !== null ? grossProfitRaw : revenue !== null && cogs !== null ? revenue - cogs : null;

  const opex = sumNullable(trends.map((t) => t.opex));
  const opProfitRaw = sumNullable(trends.map((t) => t.operatingProfit));
  const operatingProfit =
    opProfitRaw !== null ? opProfitRaw : grossProfit !== null && opex !== null ? grossProfit - opex : null;

  const grossMarginPct =
    grossProfit !== null && revenue !== null && revenue !== 0 ? (grossProfit / revenue) * 100 : null;
  const operatingMarginPct =
    operatingProfit !== null && revenue !== null && revenue !== 0 ? (operatingProfit / revenue) * 100 : null;

  const revPoints = trends.filter((t): t is TrendPoint & { revenue: number } => t.revenue !== null);
  let rangeDeltaPct: number | null = null;
  if (revPoints.length >= 2 && revPoints[0].revenue !== 0) {
    const first = revPoints[0].revenue;
    const last = revPoints[revPoints.length - 1].revenue;
    rangeDeltaPct = ((last - first) / Math.abs(first)) * 100;
  }

  let peakPeriod: string | null = null;
  let peakRevenue: number | null = null;
  for (const pt of revPoints) {
    if (peakRevenue === null || pt.revenue > peakRevenue) {
      peakRevenue = pt.revenue;
      peakPeriod = pt.period;
    }
  }

  return {
    revenue,
    cogs,
    grossProfit,
    opex,
    operatingProfit,
    grossMarginPct,
    operatingMarginPct,
    rangeDeltaPct,
    peakPeriod,
    peakRevenue,
  };
}
