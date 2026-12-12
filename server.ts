import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { extractChatAnswer, normalizeDashboardPayload } from './server/normalize.ts';
import {
  hashPasscode,
  signBearerToken,
  SlidingWindowLimiter,
  type TokenPayload,
  validateHttpsWebhookUrl,
  verifyBearerToken,
  verifyPlaintextConstantTime,
  verifyScryptPasscode,
} from './server/security.ts';
import type { UserRole } from './src/types/financial.ts';

interface AuthenticatedRequest extends Request {
  auth?: TokenPayload;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral HMAC signing secret fallback held strictly in memory
const SESSION_SECRET =
  process.env.FINSIGHT_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// One-time first-run bootstrap store (used only when FINSIGHT_ADMIN_PASSCODE env var is unset)
let claimedPasscode: { salt: string; hash: string } | null = null;

// Revoked token IDs (jti -> expiration timestamp ms)
const revokedJtis = new Map<string, number>();

// Sliding-window rate limiters
const authLimiter = new SlidingWindowLimiter(12, 15 * 60 * 1000);
const chatLimiter = new SlidingWindowLimiter(15, 60 * 1000);

function getEnvPasscode(): string {
  const raw = process.env.FINSIGHT_ADMIN_PASSCODE?.trim() || '';
  if (!raw || raw === 'MY_FINSIGHT_ADMIN_PASSCODE') {
    return '';
  }
  return raw;
}

function parseRole(input: unknown): UserRole {
  return input === 'analyst' ? 'analyst' : 'controller';
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyBearerToken(token, SESSION_SECRET, revokedJtis);
  if (!payload) {
    res.status(401).json({ error: 'Session is invalid or expired.' });
    return;
  }
  req.auth = payload;
  next();
}

async function fetchWithValidatedRedirects(
  initialUrl: URL,
  init: RequestInit,
  maxHops = 3
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    const response = await fetch(currentUrl.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return response;
      }
      if (hop === maxHops) {
        throw new Error('Webhook exceeded maximum redirect hops.');
      }
      const nextTarget = new URL(location, currentUrl).toString();
      currentUrl = await validateHttpsWebhookUrl(nextTarget);
      continue;
    }

    return response;
  }
  throw new Error('Webhook redirect validation failed.');
}

async function createApp(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  // Health probe
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Auth readiness & current token verification
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const envPasscode = getEnvPasscode();
    const envPasscodeActive = envPasscode.length > 0;
    const configured = envPasscodeActive || claimedPasscode !== null;
    const needsBootstrap = !configured;

    let authenticated = false;
    let role: UserRole | null = null;
    const token = extractBearer(req);
    if (token) {
      const verified = verifyBearerToken(token, SESSION_SECRET, revokedJtis);
      if (verified) {
        authenticated = true;
        role = verified.role;
      }
    }

    res.json({
      configured,
      needsBootstrap,
      envPasscodeActive,
      authenticated,
      role,
    });
  });

  // One-time passcode bootstrap when FINSIGHT_ADMIN_PASSCODE is unset
  app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    const limit = authLimiter.check(`auth:${clientIp}`);
    if (!limit.allowed) {
      res.status(429).json({
        error: 'Too many authentication attempts. Please wait before trying again.',
        retryAfterSeconds: limit.retryAfterSeconds,
      });
      return;
    }

    if (getEnvPasscode().length > 0 || claimedPasscode !== null) {
      res.status(409).json({
        error: 'Workspace passcode is already configured. Sign in with the existing passcode.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
      return;
    }

    const role = parseRole(req.body?.role);
    claimedPasscode = hashPasscode(passcode);

    const { token, payload } = signBearerToken(role, SESSION_SECRET);
    res.status(201).json({
      token,
      role: payload.role,
      expiresAt: payload.exp,
    });
  });

  // Passcode login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    const limit = authLimiter.check(`auth:${clientIp}`);
    if (!limit.allowed) {
      res.status(429).json({
        error: 'Too many authentication attempts. Please wait before trying again.',
        retryAfterSeconds: limit.retryAfterSeconds,
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || passcode.length > 128) {
      res.status(400).json({ error: 'Enter a valid passcode.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    let valid = false;

    if (envPasscode.length > 0) {
      valid = verifyPlaintextConstantTime(passcode, envPasscode);
    } else if (claimedPasscode !== null) {
      valid = verifyScryptPasscode(passcode, claimedPasscode);
    } else {
      res.status(403).json({
        error: 'Workspace passcode has not been claimed yet. Complete first-run setup first.',
      });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid workspace passcode.' });
      return;
    }

    const role = parseRole(req.body?.role);
    const { token, payload } = signBearerToken(role, SESSION_SECRET);
    res.json({
      token,
      role: payload.role,
      expiresAt: payload.exp,
    });
  });

  // Revoke bearer token jti on sign-out
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    pruneRevokedTokens();
    const token = extractBearer(req);
    if (token) {
      const payload = verifyBearerToken(token, SESSION_SECRET, revokedJtis);
      if (payload) {
        revokedJtis.set(payload.jti, payload.exp);
      }
    }
    res.json({ ok: true });
  });

  // Boolean readiness flags only (never return secrets or URLs)
  app.get('/api/config/status', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const dashboardUrl = process.env.N8N_DASHBOARD_URL?.trim() || '';
    const chatUrl = process.env.N8N_CHAT_URL?.trim() || '';
    const apiKey = process.env.N8N_API_KEY?.trim() || '';
    const envPasscode = getEnvPasscode();

    res.json({
      dashboardWebhookConfigured: dashboardUrl.startsWith('https://'),
      chatWebhookConfigured: chatUrl.startsWith('https://'),
      n8nApiKeyConfigured: apiKey.length > 0,
      envPasscodeConfigured: envPasscode.length > 0,
      bootstrapClaimed: claimedPasscode !== null,
      sessionTtlHours: 8,
    });
  });

  // Proxy GET /api/dashboard -> N8N_DASHBOARD_URL (15s timeout, SSRF validated, normalized)
  app.get('/api/dashboard', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    const rawUrl = process.env.N8N_DASHBOARD_URL?.trim() || '';
    if (!rawUrl) {
      res.status(503).json({
        code: 'WEBHOOK_NOT_CONFIGURED',
        error: 'Dashboard webhook URL (N8N_DASHBOARD_URL) is not configured on the server.',
      });
      return;
    }

    let validatedUrl: URL;
    try {
      validatedUrl = await validateHttpsWebhookUrl(rawUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid webhook destination.';
      res.status(400).json({ code: 'INVALID_WEBHOOK_URL', error: message });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      const apiKey = process.env.N8N_API_KEY?.trim();
      if (apiKey) {
        headers['X-FinSight-Key'] = apiKey;
      }

      const upstream = await fetchWithValidatedRedirects(validatedUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!upstream.ok) {
        res.status(502).json({
          code: 'UPSTREAM_ERROR',
          error: `Financial feed returned HTTP ${upstream.status}.`,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || '';
      const rawText = await upstream.text();
      if (!rawText.trim()) {
        res.status(502).json({
          code: 'EMPTY_UPSTREAM',
          error: 'Financial feed returned an empty payload.',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          code: 'INVALID_UPSTREAM_JSON',
          error: `Financial feed returned non-JSON content (${contentType || 'unknown'}).`,
        });
        return;
      }

      const normalized = normalizeDashboardPayload(parsed);
      res.json(normalized);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({
          code: 'UPSTREAM_TIMEOUT',
          error: 'Financial feed timed out after 15 seconds.',
        });
        return;
      }
      res.status(502).json({
        code: 'UPSTREAM_UNREACHABLE',
        error: 'Unable to reach the configured financial feed.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  // Proxy POST /api/chat -> N8N_CHAT_URL (25s timeout, 15 req/min rate limit, 1-1,000 char validation)
  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const clientIp = getClientIp(req);
    const rateKey = `chat:${req.auth?.jti || clientIp}`;
    const limit = chatLimiter.check(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: 'Analyst query limit reached. Please wait before sending another inquiry.',
        retryAfterSeconds: limit.retryAfterSeconds,
      });
      return;
    }

    const questionRaw = req.body?.question;
    if (typeof questionRaw !== 'string') {
      res.status(400).json({ error: 'Question must be a text string.' });
      return;
    }
    const question = questionRaw.trim();
    if (question.length < 1 || question.length > 1000) {
      res.status(400).json({ error: 'Question must be between 1 and 1,000 characters.' });
      return;
    }

    const rawUrl = process.env.N8N_CHAT_URL?.trim() || '';
    if (!rawUrl) {
      res.status(503).json({
        code: 'CHAT_WEBHOOK_NOT_CONFIGURED',
        error: 'AI Analyst webhook URL (N8N_CHAT_URL) is not configured on the server.',
      });
      return;
    }

    let validatedUrl: URL;
    try {
      validatedUrl = await validateHttpsWebhookUrl(rawUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid chat webhook destination.';
      res.status(400).json({ code: 'INVALID_WEBHOOK_URL', error: message });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain',
      };
      const apiKey = process.env.N8N_API_KEY?.trim();
      if (apiKey) {
        headers['X-FinSight-Key'] = apiKey;
      }

      const upstreamBody = {
        question,
        role: req.auth?.role ?? 'controller',
        currency: 'GBP',
        group: 'SterlingBridge Retail Group',
      };

      const upstream = await fetchWithValidatedRedirects(validatedUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(upstreamBody),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        res.status(502).json({
          code: 'UPSTREAM_ERROR',
          error: `AI Analyst webhook returned HTTP ${upstream.status}.`,
        });
        return;
      }

      const rawText = await upstream.text();
      let answer: string;
      try {
        const parsed = JSON.parse(rawText);
        answer = extractChatAnswer(parsed);
      } catch {
        answer = extractChatAnswer(rawText);
      }

      res.json({ answer });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({
          code: 'UPSTREAM_TIMEOUT',
          error: 'AI Analyst timed out after 25 seconds.',
        });
        return;
      }
      res.status(502).json({
        code: 'UPSTREAM_UNREACHABLE',
        error: 'Unable to reach the AI Analyst service.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FinSight AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start FinSight AI server:', err);
  process.exit(1);
});
