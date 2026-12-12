import React, { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { ConfigStatusResponse } from '../types/financial.ts';

interface SetupModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
}

export const SetupModal: React.FC<SetupModalProps> = ({ open, onClose, token }) => {
  const [status, setStatus] = useState<ConfigStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch('/api/config/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load server readiness flags.');
        return (await res.json()) as ConfigStatusResponse;
      })
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Request failed.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, token]);

  if (!open) return null;

  const rows = status
    ? [
        {
          label: 'Dashboard Telemetry Webhook',
          envVar: 'N8N_DASHBOARD_URL',
          ready: status.dashboardWebhookConfigured,
          detail: status.dashboardWebhookConfigured
            ? 'HTTPS webhook verified on server'
            : 'Not configured in server environment',
        },
        {
          label: 'AI Analyst Webhook',
          envVar: 'N8N_CHAT_URL',
          ready: status.chatWebhookConfigured,
          detail: status.chatWebhookConfigured
            ? 'HTTPS webhook verified on server'
            : 'Not configured in server environment',
        },
        {
          label: 'n8n Authentication Header Key',
          envVar: 'N8N_API_KEY',
          ready: status.n8nApiKeyConfigured,
          detail: status.n8nApiKeyConfigured
            ? 'X-FinSight-Key header active'
            : 'Optional header key not set',
        },
        {
          label: 'Workspace Passcode Mode',
          envVar: 'FINSIGHT_ADMIN_PASSCODE',
          ready: status.envPasscodeConfigured || status.bootstrapClaimed,
          detail: status.envPasscodeConfigured
            ? 'Enforced via server environment secret'
            : status.bootstrapClaimed
              ? 'Claimed via first-run scrypt bootstrap'
              : 'Unclaimed',
        },
      ]
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Connection and setup status"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-[#0A0A0C]/45" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg bg-white border border-[#0A0A0C]">
        <div className="px-6 py-5 border-b border-[#E5E2EE] flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#6D28D9]">Server Proxy Readiness</div>
            <h2 className="font-display text-2xl text-[#0A0A0C] mt-1">Connection &amp; Setup</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup modal"
            className="p-1 text-[#787482] hover:text-[#0A0A0C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-[#52505A] leading-relaxed">
            All webhook endpoints, API keys, and passcodes reside exclusively on the Express server.
            Only boolean readiness indicators are exposed to the browser.
          </p>

          {loading ? (
            <div className="py-8 text-center text-xs text-[#787482] font-mono">
              Checking server readiness...
            </div>
          ) : error ? (
            <div className="p-4 border border-[#BE123C]/30 bg-[#BE123C]/5 text-xs text-[#BE123C]">
              {error}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-[#E5E2EE] border border-[#E5E2EE]">
                {rows.map((row) => (
                  <div key={row.envVar} className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0A0A0C]">{row.label}</div>
                      <div className="text-xs text-[#787482] mt-0.5">
                        <span className="font-mono text-[#52505A]">{row.envVar}</span> · {row.detail}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 inline-flex items-center gap-1 text-xs font-mono ${
                        row.ready ? 'text-[#0A0A0C]' : 'text-[#B45309]'
                      }`}
                    >
                      {row.ready ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#6D28D9]" />
                          <span>Ready</span>
                        </>
                      ) : (
                        <span>Missing</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <details className="border border-[#E5E2EE] bg-[#FAF9FC] px-4 py-3 text-xs">
                <summary className="cursor-pointer font-medium text-[#0A0A0C]">
                  Expected n8n Dashboard JSON Contract
                </summary>
                <pre className="mt-3 p-3 bg-white border border-[#E5E2EE] text-[11px] font-mono text-[#52505A] overflow-x-auto leading-relaxed">
{`{
  "meta": { "reportingMonth": "Dec 2026", "generatedAt": "2026-12-12T08:15:00Z" },
  "summary": {
    "groupRevenue": 14820000, "cogs": 8595600, "grossProfit": 6224400,
    "opex": 4208880, "operatingProfit": 2015520, "revenueGrowthPct": 8.4
  },
  "trends": [{ "period": "Dec 2026", "revenue": 14820000, "cogs": 8595600, "opex": 4208880 }],
  "branches": [{ "name": "London Mayfair", "revenue": 3120000, "budget": 2950000, "cogs": 1716000, "opex": 858000 }],
  "anomalies": [{ "title": "...", "severity": "critical", "branch": "Birmingham Bullring", "period": "Dec 2026", "financialImpact": -140000 }]
}`}
                </pre>
              </details>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 text-xs text-[#787482]">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Session TTL: {status?.sessionTtlHours ?? 8} hours · Bearer in memory</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#0A0A0C] text-white text-xs font-medium hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
