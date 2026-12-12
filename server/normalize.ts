import type {
  AnomalyRecord,
  AnomalySeverity,
  BranchRecord,
  DashboardMeta,
  DashboardPayload,
  DashboardSummary,
  TrendPoint,
} from '../src/types/financial.ts';

type RawObj = Record<string, unknown>;

function asRecord(value: unknown): RawObj | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as RawObj;
}

function tryParseJsonString(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function unwrapRoot(raw: unknown): RawObj {
  let current: unknown = tryParseJsonString(raw);

  // If n8n returns a flat array of branch/trend/anomaly records directly
  if (Array.isArray(current) && current.length > 1) {
    const firstUnwrapped = asRecord(tryParseJsonString(current[0]));
    const firstJson = firstUnwrapped?.json ? asRecord(firstUnwrapped.json) : firstUnwrapped;
    if (firstJson && !firstJson.branches && !firstJson.summary && !firstJson.trends) {
      const normalizedItems = current.map((item) => {
        const rec = asRecord(tryParseJsonString(item));
        return rec?.json && typeof rec.json === 'object' ? rec.json : rec;
      });
      if ('period' in firstJson || 'month' in firstJson) {
        return { trends: normalizedItems };
      }
      if ('severity' in firstJson || 'financialImpact' in firstJson) {
        return { anomalies: normalizedItems };
      }
      if ('branch' in firstJson || 'branchName' in firstJson || 'name' in firstJson) {
        return { branches: normalizedItems };
      }
    }
  }

  for (let i = 0; i < 5; i++) {
    current = tryParseJsonString(current);
    if (Array.isArray(current)) {
      current = current[0];
      continue;
    }
    const obj = asRecord(current);
    if (!obj) break;
    if (obj.json && typeof obj.json === 'object') {
      current = obj.json;
      continue;
    }
    const hasTopKeys = Boolean(
      obj.branches ||
        obj.summary ||
        obj.kpis ||
        obj.trends ||
        obj.anomalies ||
        obj.groupRevenue ||
        obj.group_revenue
    );
    if (!hasTopKeys) {
      const wrapperKey = ['body', 'data', 'output', 'result', 'payload', 'dashboard', 'response'].find(
        (key) => {
          const candidate = tryParseJsonString(obj[key]);
          return candidate && typeof candidate === 'object';
        }
      );
      if (wrapperKey) {
        current = obj[wrapperKey];
        continue;
      }
    }
    break;
  }

  return asRecord(current) ?? {};
}

function pick(obj: RawObj | null, keys: string[]): unknown {
  if (!obj) return undefined;
  for (const key of keys) {
    if (key in obj && obj[key] !== undefined) {
      return obj[key];
    }
  }
  return undefined;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[£,\s%]/g, '').trim();
    if (!cleaned || cleaned.toLowerCase() === 'n/a' || cleaned === '-') return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toStringOr(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function toNullableString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

function normalizeSeverity(value: unknown): AnomalySeverity {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (text.includes('crit') || text === 'p1' || text === 'sev1') return 'critical';
  if (text.includes('high') || text === 'p2' || text === 'sev2') return 'high';
  if (text.includes('med') || text.includes('mod') || text.includes('warn')) return 'medium';
  return 'low';
}

function calcPct(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator === 0) return null;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function sumNullable(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  return valid.reduce((acc, n) => acc + n, 0);
}

function normalizeBranch(item: unknown, index: number): BranchRecord | null {
  const rawObj = asRecord(item);
  if (!rawObj) return null;
  const obj = rawObj.json && typeof rawObj.json === 'object' ? (rawObj.json as RawObj) : rawObj;

  const name = toStringOr(
    pick(obj, ['name', 'branch', 'branchName', 'branch_name', 'store', 'storeName', 'location']),
    `Branch ${index + 1}`
  );
  const id = toStringOr(pick(obj, ['id', 'branchId', 'branch_id', 'code']), `branch-${index + 1}`);
  const revenue = toNullableNumber(
    pick(obj, ['revenue', 'sales', 'actualRevenue', 'actual_revenue', 'turnover', 'netRevenue'])
  );
  const budget = toNullableNumber(
    pick(obj, ['budget', 'budgetRevenue', 'budget_revenue', 'target', 'targetRevenue', 'plan'])
  );
  const cogs = toNullableNumber(
    pick(obj, ['cogs', 'costOfGoodsSold', 'cost_of_goods_sold', 'costOfSales', 'cost_of_sales'])
  );
  const opex = toNullableNumber(
    pick(obj, ['opex', 'operatingExpenses', 'operating_expenses', 'overheads', 'operatingCosts'])
  );

  const grossProfitRaw = toNullableNumber(pick(obj, ['grossProfit', 'gross_profit', 'gp']));
  const grossProfit =
    grossProfitRaw !== null ? grossProfitRaw : revenue !== null && cogs !== null ? revenue - cogs : null;

  const operatingProfitRaw = toNullableNumber(
    pick(obj, ['operatingProfit', 'operating_profit', 'ebit', 'netOperatingProfit', 'opProfit'])
  );
  const operatingProfit =
    operatingProfitRaw !== null
      ? operatingProfitRaw
      : grossProfit !== null && opex !== null
        ? grossProfit - opex
        : null;

  const varianceRaw = toNullableNumber(pick(obj, ['variance', 'budgetVariance', 'budget_variance']));
  const variance = varianceRaw !== null ? varianceRaw : revenue !== null && budget !== null ? revenue - budget : null;

  const variancePctRaw = toNullableNumber(
    pick(obj, ['variancePct', 'variance_pct', 'budgetVariancePct', 'budget_variance_pct'])
  );
  const variancePct = variancePctRaw !== null ? variancePctRaw : calcPct(variance, budget);

  const grossMarginRaw = toNullableNumber(
    pick(obj, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin'])
  );
  const grossMarginPct = grossMarginRaw !== null ? grossMarginRaw : calcPct(grossProfit, revenue);

  const operatingMarginRaw = toNullableNumber(
    pick(obj, [
      'operatingMarginPct',
      'operating_margin_pct',
      'operatingMargin',
      'operating_margin',
      'opMarginPct',
      'ebitMargin',
    ])
  );
  const operatingMarginPct = operatingMarginRaw !== null ? operatingMarginRaw : calcPct(operatingProfit, revenue);

  const budgetUtilisationRaw = toNullableNumber(
    pick(obj, [
      'budgetUtilisationPct',
      'budgetUtilizationPct',
      'budget_utilisation_pct',
      'budget_utilization_pct',
      'utilisationPct',
      'utilizationPct',
      'budgetAttainmentPct',
    ])
  );
  const budgetUtilisationPct =
    budgetUtilisationRaw !== null ? budgetUtilisationRaw : calcPct(revenue, budget);

  return {
    id,
    name,
    region: toStringOr(pick(obj, ['region', 'area', 'territory']), 'United Kingdom'),
    manager: toStringOr(pick(obj, ['manager', 'branchManager', 'branch_manager', 'lead']), 'Unassigned'),
    revenue,
    budget,
    variance,
    variancePct,
    cogs,
    grossProfit,
    grossMarginPct,
    opex,
    operatingProfit,
    operatingMarginPct,
    budgetUtilisationPct,
    growthPct: toNullableNumber(
      pick(obj, ['growthPct', 'growth_pct', 'revenueGrowthPct', 'yoyGrowth', 'growth'])
    ),
    alertCount: toNullableNumber(pick(obj, ['alertCount', 'alert_count', 'alerts', 'anomaliesCount'])),
  };
}

function normalizeTrend(item: unknown, index: number): TrendPoint | null {
  const rawObj = asRecord(item);
  if (!rawObj) return null;
  const obj = rawObj.json && typeof rawObj.json === 'object' ? (rawObj.json as RawObj) : rawObj;

  const period = toStringOr(
    pick(obj, ['period', 'month', 'date', 'label', 'reportingPeriod', 'reporting_period']),
    `Period ${index + 1}`
  );
  const revenue = toNullableNumber(
    pick(obj, ['revenue', 'groupRevenue', 'group_revenue', 'sales', 'turnover'])
  );
  const cogs = toNullableNumber(
    pick(obj, ['cogs', 'costOfGoodsSold', 'cost_of_goods_sold', 'costOfSales', 'cost_of_sales'])
  );
  const opex = toNullableNumber(
    pick(obj, ['opex', 'operatingExpenses', 'operating_expenses', 'overheads'])
  );

  const grossProfitRaw = toNullableNumber(pick(obj, ['grossProfit', 'gross_profit', 'gp']));
  const grossProfit =
    grossProfitRaw !== null ? grossProfitRaw : revenue !== null && cogs !== null ? revenue - cogs : null;

  const operatingProfitRaw = toNullableNumber(
    pick(obj, ['operatingProfit', 'operating_profit', 'ebit', 'opProfit'])
  );
  const operatingProfit =
    operatingProfitRaw !== null
      ? operatingProfitRaw
      : grossProfit !== null && opex !== null
        ? grossProfit - opex
        : null;

  const grossMarginRaw = toNullableNumber(
    pick(obj, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin'])
  );
  const grossMarginPct = grossMarginRaw !== null ? grossMarginRaw : calcPct(grossProfit, revenue);

  const operatingMarginRaw = toNullableNumber(
    pick(obj, [
      'operatingMarginPct',
      'operating_margin_pct',
      'operatingMargin',
      'operating_margin',
      'opMarginPct',
    ])
  );
  const operatingMarginPct = operatingMarginRaw !== null ? operatingMarginRaw : calcPct(operatingProfit, revenue);

  return {
    period,
    revenue,
    cogs,
    grossProfit,
    opex,
    operatingProfit,
    grossMarginPct,
    operatingMarginPct,
    budgetRevenue: toNullableNumber(
      pick(obj, ['budgetRevenue', 'budget_revenue', 'budget', 'target'])
    ),
  };
}

function normalizeAnomaly(item: unknown, index: number): AnomalyRecord | null {
  const rawObj = asRecord(item);
  if (!rawObj) return null;
  const obj = rawObj.json && typeof rawObj.json === 'object' ? (rawObj.json as RawObj) : rawObj;

  const id = toStringOr(pick(obj, ['id', 'anomalyId', 'anomaly_id', 'code']), `ANM-${index + 1}`);
  const title = toStringOr(
    pick(obj, ['title', 'headline', 'summary', 'name', 'type']),
    `Financial Variance #${index + 1}`
  );
  const description = toStringOr(
    pick(obj, ['description', 'detail', 'details', 'explanation', 'message', 'reason']),
    'Variance threshold exceeded.'
  );
  const severity = normalizeSeverity(pick(obj, ['severity', 'level', 'priority', 'risk']));
  const branch = toStringOr(pick(obj, ['branch', 'branchName', 'branch_name', 'store']), 'Group');
  const category = toStringOr(pick(obj, ['category', 'domain', 'metricCategory', 'type']), 'Variance');
  const period = toStringOr(
    pick(obj, ['period', 'month', 'reportingMonth', 'reporting_month', 'date']),
    'Current'
  );
  const detectedAt = toNullableString(
    pick(obj, ['detectedAt', 'detected_at', 'timestamp', 'createdAt', 'created_at'])
  );
  const financialImpact = toNullableNumber(
    pick(obj, ['financialImpact', 'financial_impact', 'impact', 'amount', 'varianceAmount'])
  );
  const metric = toStringOr(pick(obj, ['metric', 'kpi', 'field']), 'Operating Margin');
  const status = toStringOr(pick(obj, ['status', 'state']), 'Open');

  return {
    id,
    title,
    description,
    severity,
    branch,
    category,
    period,
    detectedAt,
    financialImpact,
    metric,
    status,
  };
}

export function normalizeDashboardPayload(raw: unknown): DashboardPayload {
  const root = unwrapRoot(raw);

  const metaObj = asRecord(pick(root, ['meta', 'metadata', 'header'])) ?? root;
  const summaryObj =
    asRecord(
      pick(root, ['summary', 'kpis', 'kpi', 'groupSummary', 'group_summary', 'groupKpis', 'metrics', 'totals'])
    ) ?? root;

  const rawBranches = pick(root, [
    'branches',
    'branchPerformance',
    'branch_performance',
    'stores',
    'locations',
    'branchData',
  ]);
  const branches: BranchRecord[] = Array.isArray(rawBranches)
    ? rawBranches.map(normalizeBranch).filter((b): b is BranchRecord => b !== null)
    : [];

  const rawTrends = pick(root, [
    'trends',
    'trend',
    'series',
    'history',
    'monthlyTrends',
    'monthly_trends',
    'monthlyData',
    'timeSeries',
    'periods',
  ]);
  const trends: TrendPoint[] = Array.isArray(rawTrends)
    ? rawTrends.map(normalizeTrend).filter((t): t is TrendPoint => t !== null)
    : [];

  const rawAnomalies = pick(root, [
    'anomalies',
    'alerts',
    'flags',
    'exceptions',
    'issues',
    'warnings',
    'incidents',
  ]);
  const anomaliesArrayProvided = Array.isArray(rawAnomalies);
  const anomalies: AnomalyRecord[] = anomaliesArrayProvided
    ? rawAnomalies.map(normalizeAnomaly).filter((a): a is AnomalyRecord => a !== null)
    : [];

  const latestTrend = trends.length ? trends[trends.length - 1] : null;
  const prevTrend = trends.length >= 2 ? trends[trends.length - 2] : null;

  const groupRevenueRaw = toNullableNumber(
    pick(summaryObj, [
      'groupRevenue',
      'group_revenue',
      'totalRevenue',
      'total_revenue',
      'revenue',
      'turnover',
      'netRevenue',
    ])
  );
  const groupRevenue =
    groupRevenueRaw !== null
      ? groupRevenueRaw
      : sumNullable(branches.map((b) => b.revenue)) ?? latestTrend?.revenue ?? null;

  const cogsRaw = toNullableNumber(
    pick(summaryObj, ['cogs', 'totalCogs', 'total_cogs', 'costOfGoodsSold', 'costOfSales', 'cost_of_sales'])
  );
  const cogs =
    cogsRaw !== null
      ? cogsRaw
      : sumNullable(branches.map((b) => b.cogs)) ?? latestTrend?.cogs ?? null;

  const opexRaw = toNullableNumber(
    pick(summaryObj, [
      'opex',
      'totalOpex',
      'total_opex',
      'operatingExpenses',
      'operating_expenses',
      'overheads',
    ])
  );
  const opex =
    opexRaw !== null
      ? opexRaw
      : sumNullable(branches.map((b) => b.opex)) ?? latestTrend?.opex ?? null;

  const grossProfitRaw = toNullableNumber(
    pick(summaryObj, ['grossProfit', 'gross_profit', 'totalGrossProfit', 'total_gross_profit', 'gp'])
  );
  const grossProfit =
    grossProfitRaw !== null
      ? grossProfitRaw
      : groupRevenue !== null && cogs !== null
        ? groupRevenue - cogs
        : sumNullable(branches.map((b) => b.grossProfit)) ?? latestTrend?.grossProfit ?? null;

  const operatingProfitRaw = toNullableNumber(
    pick(summaryObj, [
      'operatingProfit',
      'operating_profit',
      'totalOperatingProfit',
      'total_operating_profit',
      'ebit',
      'opProfit',
    ])
  );
  const operatingProfit =
    operatingProfitRaw !== null
      ? operatingProfitRaw
      : grossProfit !== null && opex !== null
        ? grossProfit - opex
        : sumNullable(branches.map((b) => b.operatingProfit)) ?? latestTrend?.operatingProfit ?? null;

  const grossMarginRaw = toNullableNumber(
    pick(summaryObj, ['grossMarginPct', 'gross_margin_pct', 'grossMargin', 'gross_margin'])
  );
  const grossMarginPct = grossMarginRaw !== null ? grossMarginRaw : calcPct(grossProfit, groupRevenue);

  const operatingMarginRaw = toNullableNumber(
    pick(summaryObj, [
      'operatingMarginPct',
      'operating_margin_pct',
      'operatingMargin',
      'operating_margin',
      'opMarginPct',
      'ebitMargin',
    ])
  );
  const operatingMarginPct =
    operatingMarginRaw !== null ? operatingMarginRaw : calcPct(operatingProfit, groupRevenue);

  const revenueGrowthRaw = toNullableNumber(
    pick(summaryObj, [
      'revenueGrowthPct',
      'revenue_growth_pct',
      'growthPct',
      'growth_pct',
      'yoyGrowthPct',
      'momGrowthPct',
    ])
  );

  let derivedGrowthPct: number | null = null;
  if (
    latestTrend?.revenue !== null &&
    latestTrend?.revenue !== undefined &&
    prevTrend?.revenue !== null &&
    prevTrend?.revenue !== undefined &&
    prevTrend.revenue !== 0
  ) {
    derivedGrowthPct = Number(
      (((latestTrend.revenue - prevTrend.revenue) / Math.abs(prevTrend.revenue)) * 100).toFixed(2)
    );
  } else {
    const validGrowthBranches = branches.filter(
      (b): b is BranchRecord & { growthPct: number } => b.growthPct !== null
    );
    if (validGrowthBranches.length > 0) {
      const avg =
        validGrowthBranches.reduce((acc, b) => acc + b.growthPct, 0) / validGrowthBranches.length;
      derivedGrowthPct = Number(avg.toFixed(2));
    }
  }

  const criticalFromAnomalies = anomalies.filter((a) => a.severity === 'critical').length;
  const highFromAnomalies = anomalies.filter((a) => a.severity === 'high').length;

  const criticalAlertsRaw = toNullableNumber(
    pick(summaryObj, ['criticalAlerts', 'critical_alerts', 'criticalCount', 'critical_count'])
  );
  const highAlertsRaw = toNullableNumber(
    pick(summaryObj, ['highAlerts', 'high_alerts', 'highCount', 'high_count'])
  );

  const summary: DashboardSummary = {
    groupRevenue,
    grossProfit,
    operatingProfit,
    cogs,
    opex,
    grossMarginPct,
    operatingMarginPct,
    revenueGrowthPct: revenueGrowthRaw !== null ? revenueGrowthRaw : derivedGrowthPct,
    criticalAlerts:
      criticalAlertsRaw !== null
        ? criticalAlertsRaw
        : anomaliesArrayProvided
          ? criticalFromAnomalies
          : null,
    highAlerts:
      highAlertsRaw !== null ? highAlertsRaw : anomaliesArrayProvided ? highFromAnomalies : null,
  };

  const meta: DashboardMeta = {
    companyName: toStringOr(
      pick(metaObj, ['companyName', 'company_name', 'groupName', 'organization']),
      'SterlingBridge Retail Group'
    ),
    reportingMonth: toStringOr(
      pick(metaObj, ['reportingMonth', 'reporting_month', 'period', 'asOf']),
      trends.length ? trends[trends.length - 1].period : 'Current Period'
    ),
    currency: 'GBP',
    generatedAt: toNullableString(
      pick(metaObj, ['generatedAt', 'generated_at', 'updatedAt', 'updated_at', 'timestamp'])
    ),
  };

  return {
    meta,
    summary,
    trends,
    branches,
    anomalies,
  };
}

export function extractChatAnswer(raw: unknown): string {
  if (typeof raw === 'string') {
    return raw.trim() || 'No response text was returned by the analyst service.';
  }
  if (Array.isArray(raw) && raw.length > 0) {
    return extractChatAnswer(raw[0]);
  }
  const obj = asRecord(raw);
  if (!obj) {
    return 'No response text was returned by the analyst service.';
  }
  const candidate = pick(obj, ['answer', 'output', 'text', 'message', 'response', 'reply', 'content']);
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (candidate && typeof candidate === 'object') {
    return extractChatAnswer(candidate);
  }
  return 'No response text was returned by the analyst service.';
}
