import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import type { AuthStatusResponse, AuthTokenResponse, UserRole } from '../types/financial.ts';

interface AuthScreenProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (auth: AuthTokenResponse) => void;
  onRefreshAuthStatus: () => Promise<void>;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  authStatus,
  onAuthenticated,
  onRefreshAuthStatus,
}) => {
  const isBootstrap = authStatus.needsBootstrap;
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [role, setRole] = useState<UserRole>('controller');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    setError(null);
    setConfirmPasscode('');
  }, [isBootstrap]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || cooldownSeconds > 0) return;
    setError(null);

    const trimmed = passcode.trim();
    if (!trimmed) {
      setError('Enter your workspace passcode.');
      return;
    }

    if (isBootstrap) {
      if (trimmed.length < 8) {
        setError('Workspace passcode must be at least 8 characters.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setError('Passcode entries do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed, role }),
      });

      const data = (await response.json().catch(() => ({}))) as Partial<AuthTokenResponse> & {
        error?: string;
        retryAfterSeconds?: number;
      };

      if (!response.ok) {
        if (response.status === 429 && typeof data.retryAfterSeconds === 'number') {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        if (response.status === 409 || response.status === 403) {
          await onRefreshAuthStatus();
        }
        setError(data.error || `Authentication failed (HTTP ${response.status}).`);
        return;
      }

      if (!data.token || !data.role || !data.expiresAt) {
        setError('Unexpected response from authentication service.');
        return;
      }

      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated({
        token: data.token,
        role: data.role,
        expiresAt: data.expiresAt,
      });
    } catch {
      setError('Network error while contacting workspace authentication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white text-[#0A0A0C]">
      {/* Left Panel: Black Silk Executive Folio */}
      <aside className="lg:col-span-5 bg-[#0A0A0C] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r border-[#24222B]">
        {/* Architectural Silk Hairline SVG Motif */}
        <svg
          aria-hidden="true"
          viewBox="0 0 480 640"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
          preserveAspectRatio="none"
        >
          <path d="M 0 140 C 180 120, 310 220, 480 180" fill="none" stroke="#6D28D9" strokeWidth="1" />
          <path d="M 0 190 C 160 175, 330 280, 480 230" fill="none" stroke="#4C1D95" strokeWidth="0.75" />
          <path d="M 0 510 C 190 460, 320 560, 480 490" fill="none" stroke="#3B3846" strokeWidth="0.75" />
          <line x1="56" y1="0" x2="56" y2="640" stroke="#24222B" strokeWidth="1" />
        </svg>

        <div className="relative z-10 space-y-10">
          <div className="flex items-center justify-between border-b border-white/15 pb-6">
            <span className="font-display text-2xl tracking-tight text-white">FinSight AI</span>
            <span className="font-mono text-xs tracking-wide text-white/60">GBP (£)</span>
          </div>

          <div className="space-y-5 max-w-md pt-4">
            <p className="text-xs font-medium tracking-wide text-[#A78BFA]">
              SterlingBridge Retail Group · United Kingdom
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] tracking-tight text-white">
              Executive financial intelligence and group ledger control.
            </h1>
            <p className="text-sm sm:text-base text-white/70 leading-relaxed">
              Consolidated multi-branch P&amp;L telemetry, variance anomaly governance, and direct AI
              financial analysis under strict server-side proxy isolation.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-12 mt-12 border-t border-white/15 grid grid-cols-2 gap-6 text-xs">
          <div className="space-y-1">
            <div className="text-white/50">Session Architecture</div>
            <div className="font-mono text-white/90">In-Memory Bearer · 8h TTL</div>
          </div>
          <div className="space-y-1">
            <div className="text-white/50">Reporting Standard</div>
            <div className="font-mono text-white/90">UK Retail · GBP (£)</div>
          </div>
        </div>
      </aside>

      {/* Right Panel: Pure White Passcode Login / Bootstrap */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-3 border-b border-[#E5E2EE] pb-6">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6D28D9]">
              <ShieldCheck className="w-4 h-4" />
              <span>{isBootstrap ? 'First-Run Workspace Claim' : 'Executive Access Verification'}</span>
            </div>
            <h2 className="font-display text-3xl text-[#0A0A0C] tracking-tight">
              {isBootstrap ? 'Configure workspace passcode' : 'Sign in to FinSight AI'}
            </h2>
            <p className="text-sm text-[#52505A] leading-relaxed">
              {isBootstrap
                ? 'No server passcode is configured yet. Claim this workspace by establishing an executive passcode (hashed with scrypt on the server).'
                : 'Enter your SterlingBridge workspace passcode to open a signed 8-hour session.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Role Selection */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#52505A]">Workspace Role</legend>
              <div className="grid grid-cols-2 gap-3">
                {(['controller', 'analyst'] as const).map((option) => {
                  const active = role === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setRole(option)}
                      className={`px-4 py-2.5 text-left border transition-colors ${
                        active
                          ? 'border-[#6D28D9] bg-[#FAF9FC] text-[#0A0A0C]'
                          : 'border-[#E5E2EE] bg-white text-[#52505A] hover:border-[#0A0A0C]/40'
                      }`}
                    >
                      <div className="text-sm font-semibold capitalize">{option}</div>
                      <div className="text-xs text-[#787482] mt-0.5">
                        {option === 'controller' ? 'Group P&L & audit sign-off' : 'Branch variance & AI query'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Passcode Field */}
            <div className="space-y-2">
              <label htmlFor="workspace-passcode" className="block text-xs font-medium text-[#52505A]">
                {isBootstrap ? 'Create Workspace Passcode (8+ characters)' : 'Workspace Passcode'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#787482] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="workspace-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete={isBootstrap ? 'new-password' : 'current-password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={isBootstrap ? 'Minimum 8 characters' : 'Enter passcode'}
                  className="w-full pl-10 pr-11 py-3 text-sm bg-white border border-[#E5E2EE] text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none focus:border-[#6D28D9] font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#787482] hover:text-[#0A0A0C]"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isBootstrap && (
              <div className="space-y-2">
                <label htmlFor="confirm-passcode" className="block text-xs font-medium text-[#52505A]">
                  Confirm Workspace Passcode
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#787482] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confirm-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-[#E5E2EE] text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none focus:border-[#6D28D9] font-mono"
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-4 py-3 border border-[#BE123C]/30 bg-[#BE123C]/5 text-xs text-[#BE123C] leading-relaxed"
              >
                {error}
                {cooldownSeconds > 0 && (
                  <span className="block font-mono tabular-nums mt-1">
                    Retry available in {cooldownSeconds}s
                  </span>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cooldownSeconds > 0}
              className="w-full py-3 px-5 bg-[#0A0A0C] text-white text-sm font-medium hover:bg-[#4C1D95] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Verifying...'
                  : isBootstrap
                    ? 'Claim Workspace & Enter'
                    : 'Unlock Financial Command Centre'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-[#787482] leading-relaxed border-t border-[#E5E2EE] pt-5">
            {authStatus.envPasscodeActive ? (
              <>
                Access is verified against{' '}
                <span className="font-mono text-[#52505A]">FINSIGHT_ADMIN_PASSCODE</span> from
                server environment secrets. Tokens stay strictly in active memory for 8 hours.
              </>
            ) : (
              <>
                Tokens remain strictly in active memory and expire after 8 hours or upon sign-out.
                Configure <span className="font-mono text-[#52505A]">FINSIGHT_ADMIN_PASSCODE</span>{' '}
                in environment secrets to enforce a static group passcode.
              </>
            )}
          </p>
        </div>
      </main>
    </div>
  );
};
