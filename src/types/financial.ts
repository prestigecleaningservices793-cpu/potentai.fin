export type UserRole = 'controller' | 'analyst';

export type CurrencyScale = 'exact' | 'compact';

export type DatePreset = 'all' | '3m' | '6m' | '12m' | 'ytd' | 'custom';

export type NavPage = 'overview' | 'branches' | 'anomalies' | 'analyst';

export type AnomalySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface DashboardMeta {
  companyName: string;
  reportingMonth: string;
  currency: 'GBP';
  generatedAt: string | null;
}

export interface DashboardSummary {
  groupRevenue: number | null;
  grossProfit: number | null;
  operatingProfit: number | null;
  cogs: number | null;
  opex: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  revenueGrowthPct: number | null;
  criticalAlerts: number | null;
  highAlerts: number | null;
}

export interface TrendPoint {
  period: string;
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  opex: number | null;
  operatingProfit: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  budgetRevenue: number | null;
}

export interface BranchRecord {
  id: string;
  name: string;
  region: string;
  manager: string;
  revenue: number | null;
  budget: number | null;
  variance: number | null;
  variancePct: number | null;
  cogs: number | null;
  grossProfit: number | null;
  grossMarginPct: number | null;
  opex: number | null;
  operatingProfit: number | null;
  operatingMarginPct: number | null;
  budgetUtilisationPct: number | null;
  growthPct: number | null;
  alertCount: number | null;
}

export interface AnomalyRecord {
  id: string;
  title: string;
  description: string;
  severity: AnomalySeverity;
  branch: string;
  category: string;
  period: string;
  detectedAt: string | null;
  financialImpact: number | null;
  metric: string;
  status: string;
}

export interface DashboardPayload {
  meta: DashboardMeta;
  summary: DashboardSummary;
  trends: TrendPoint[];
  branches: BranchRecord[];
  anomalies: AnomalyRecord[];
}

export interface AuthStatusResponse {
  configured: boolean;
  needsBootstrap: boolean;
  envPasscodeActive: boolean;
  authenticated: boolean;
  role: UserRole | null;
}

export interface AuthTokenResponse {
  token: string;
  role: UserRole;
  expiresAt: number;
}

export interface ConfigStatusResponse {
  dashboardWebhookConfigured: boolean;
  chatWebhookConfigured: boolean;
  n8nApiKeyConfigured: boolean;
  envPasscodeConfigured: boolean;
  bootstrapClaimed: boolean;
  sessionTtlHours: number;
}
