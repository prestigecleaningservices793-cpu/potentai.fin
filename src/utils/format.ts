import type { CurrencyScale } from '../types/financial.ts';

export function formatGBP(
  value: number | null | undefined,
  scale: CurrencyScale = 'exact',
  options?: { signed?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }

  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';

  if (scale === 'compact') {
    if (abs >= 1_000_000_000) {
      return `${sign}£${(abs / 1_000_000_000).toFixed(2)}B`;
    }
    if (abs >= 1_000_000) {
      return `${sign}£${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}£${(abs / 1_000).toFixed(1)}K`;
    }
    return `${sign}£${Math.round(abs).toLocaleString('en-GB')}`;
  }

  const maxFraction = options?.decimals ?? 0;
  const formatted = new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: maxFraction,
    maximumFractionDigits: maxFraction,
  }).format(abs);

  return `${sign}£${formatted}`;
}

export function formatPercent(
  value: number | null | undefined,
  options?: { signed?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const decimals = options?.decimals ?? 1;
  const sign = value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return new Intl.NumberFormat('en-GB').format(Math.round(value));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'N/A';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

export function isDataStale(generatedAt: string | null | undefined, thresholdHours = 24): boolean {
  if (!generatedAt) return false;
  const ms = Date.parse(generatedAt);
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms > thresholdHours * 60 * 60 * 1000;
}

function escapeCsvCell(cell: string | number | null | undefined): string {
  if (cell === null || cell === undefined) return 'N/A';
  const str = String(cell);
  // Mitigate spreadsheet formula injection
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
