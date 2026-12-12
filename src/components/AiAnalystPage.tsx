import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'analyst' | 'error';
  text: string;
  timestamp: string;
}

interface AiAnalystPageProps {
  token: string;
  prefillPrompt: string | null;
  onClearPrefill: () => void;
  onUnauthorized: () => void;
  onOpenSetup: () => void;
}

const SUGGESTED_INQUIRIES = [
  'Summarise the primary drivers behind SterlingBridge Group operating margin this period.',
  'Which UK branches are currently tracking below budget and why?',
  'Triage the top critical financial anomalies by GBP impact and recommend corrective action.',
  'Compare London Mayfair operating efficiency against Birmingham Bullring.',
];

const MAX_CHARS = 1000;

export const AiAnalystPage: React.FC<AiAnalystPageProps> = ({
  token,
  prefillPrompt,
  onClearPrefill,
  onUnauthorized,
  onOpenSetup,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [webhookMissing, setWebhookMissing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt.slice(0, MAX_CHARS));
      onClearPrefill();
    }
  }, [prefillPrompt, onClearPrefill]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || question.length > MAX_CHARS || sending || cooldownSeconds > 0) return;

    const nowLabel = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
        timestamp: nowLabel,
      },
    ]);
    setInput('');
    setSending(true);
    setWebhookMissing(false);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question }),
      });

      if (res.status === 401) {
        onUnauthorized();
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        answer?: string;
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
      };

      if (!res.ok) {
        if (res.status === 429 && typeof data.retryAfterSeconds === 'number') {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        if (data.code === 'CHAT_WEBHOOK_NOT_CONFIGURED') {
          setWebhookMissing(true);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            text: data.error || `Request failed with HTTP ${res.status}.`,
            timestamp: nowLabel,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'analyst',
          text: typeof data.answer === 'string' ? data.answer : 'No response text returned.',
          timestamp: nowLabel,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: 'Network error while communicating with the AI Analyst proxy.',
          timestamp: nowLabel,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const trimmedLength = input.trim().length;
  const overLimit = input.length > MAX_CHARS;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <header className="border-b border-[#E5E2EE] pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6D28D9]">
            SterlingBridge AI Briefing Desk · GBP (£)
          </div>
          <h1 className="font-display text-3xl text-[#0A0A0C] mt-1">AI Financial Analyst</h1>
          <p className="text-xs text-[#787482] mt-1">
            Direct plain-text executive inquiry proxied securely to N8N_CHAT_URL
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#52505A] border border-[#E5E2EE] hover:border-[#0A0A0C] hover:text-[#0A0A0C] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Transcript</span>
          </button>
        )}
      </header>

      {webhookMissing && (
        <div className="px-4 py-3 border border-[#B45309]/40 bg-[#B45309]/5 text-xs text-[#B45309] flex flex-wrap items-center justify-between gap-3">
          <span>
            <span className="font-mono font-semibold">N8N_CHAT_URL</span> is not configured on the
            server. Add your HTTPS webhook URL in environment secrets to enable live responses.
          </span>
          <button
            type="button"
            onClick={onOpenSetup}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Check Setup
          </button>
        </div>
      )}

      {/* Transcript Container */}
      <section className="border border-[#E5E2EE] bg-white min-h-[380px] flex flex-col justify-between">
        <div className="p-5 sm:p-6 space-y-6 flex-1">
          {messages.length === 0 ? (
            <div className="space-y-5 py-4">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl text-[#0A0A0C]">
                  Suggested Executive Inquiries
                </h2>
                <p className="text-xs text-[#787482]">
                  Select a prompt below or compose a bespoke question in up to 1,000 characters.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTED_INQUIRIES.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="p-4 text-left border border-[#E5E2EE] bg-[#FAF9FC] hover:border-[#6D28D9] transition-colors text-xs text-[#0A0A0C] leading-relaxed cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((msg) => (
                <article
                  key={msg.id}
                  className={`pb-5 border-b border-[#E5E2EE] last:border-b-0 last:pb-0 space-y-2 ${
                    msg.role === 'user' ? 'bg-[#FAF9FC] p-4 border border-[#E5E2EE]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span
                      className={
                        msg.role === 'user'
                          ? 'text-[#6D28D9] font-semibold'
                          : msg.role === 'error'
                            ? 'text-[#BE123C] font-semibold'
                            : 'text-[#0A0A0C] font-semibold'
                      }
                    >
                      {msg.role === 'user'
                        ? 'Executive Inquiry'
                        : msg.role === 'error'
                          ? 'Service Notice'
                          : 'FinSight AI Analyst'}
                    </span>
                    <span className="text-[#787482]">{msg.timestamp}</span>
                  </div>
                  <p
                    className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      msg.role === 'error' ? 'text-[#BE123C]' : 'text-[#0A0A0C]'
                    }`}
                  >
                    {msg.text}
                  </p>
                </article>
              ))}

              {sending && (
                <div className="py-3 text-xs font-mono text-[#6D28D9]">
                  Querying FinSight Analyst service...
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <form onSubmit={handleSubmit} className="border-t border-[#E5E2EE] bg-[#FAF9FC] p-4 space-y-3">
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1100}
            placeholder="Ask about GBP revenue drivers, branch budget variances, COGS trends, or anomaly root causes..."
            className="w-full p-3 text-sm bg-white border border-[#E5E2EE] text-[#0A0A0C] placeholder:text-[#787482] focus:outline-none focus:border-[#6D28D9] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className={overLimit ? 'text-[#BE123C]' : 'text-[#787482]'}>
                {input.length} / {MAX_CHARS} chars
              </span>
              {cooldownSeconds > 0 && (
                <span className="text-[#BE123C]">
                  Rate limit cooldown: {cooldownSeconds}s
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={sending || trimmedLength === 0 || overLimit || cooldownSeconds > 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A0A0C] text-white text-xs font-medium hover:bg-[#4C1D95] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span>{sending ? 'Sending...' : 'Submit Inquiry'}</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
