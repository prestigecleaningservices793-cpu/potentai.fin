import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { UserRole } from '../src/types/financial.ts';

export interface TokenPayload {
  sub: string;
  role: UserRole;
  iat: number;
  exp: number;
  jti: string;
}

export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return -1;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inCidr4(ipInt: number, baseIp: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (ipInt < 0 || baseInt < 0) return true;
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const ipVersion = net.isIP(ip);
  if (ipVersion === 0) return true;

  if (ipVersion === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt < 0) return true;
    return (
      inCidr4(ipInt, '0.0.0.0', 8) ||
      inCidr4(ipInt, '10.0.0.0', 8) ||
      inCidr4(ipInt, '100.64.0.0', 10) ||
      inCidr4(ipInt, '127.0.0.0', 8) ||
      inCidr4(ipInt, '169.254.0.0', 16) ||
      inCidr4(ipInt, '172.16.0.0', 12) ||
      inCidr4(ipInt, '192.0.0.0', 24) ||
      inCidr4(ipInt, '192.0.2.0', 24) ||
      inCidr4(ipInt, '192.168.0.0', 16) ||
      inCidr4(ipInt, '198.18.0.0', 15) ||
      inCidr4(ipInt, '198.51.100.0', 24) ||
      inCidr4(ipInt, '203.0.113.0', 24) ||
      inCidr4(ipInt, '224.0.0.0', 4) ||
      inCidr4(ipInt, '240.0.0.0', 4)
    );
  }

  // IPv6 checks
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mappedV4 = ip.slice('::ffff:'.length);
    if (net.isIP(mappedV4) === 4) {
      return isBlockedIp(mappedV4);
    }
    return true;
  }
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local address fc00::/7
  if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (ip.startsWith('ff')) return true; // Multicast ff00::/8
  return false;
}

export async function validateHttpsWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Webhook URL is malformed.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Webhook URL must use HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL must not include embedded credentials.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error('Webhook host is restricted.');
  }

  if (net.isIP(host) !== 0) {
    if (isBlockedIp(host)) {
      throw new Error('Webhook IP address is in a restricted range.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true, verbatim: true });
  if (!resolved.length) {
    throw new Error('Webhook host could not be resolved.');
  }

  for (const record of resolved) {
    if (isBlockedIp(record.address)) {
      throw new Error('Webhook resolves to a restricted network address.');
    }
  }

  return parsed;
}

export function hashPasscode(passcode: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyScryptPasscode(passcode: string, stored: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(passcode, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(inputDigest, expectedDigest);
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signBearerToken(role: UserRole, secret: string): { token: string; payload: TokenPayload } {
  const now = Date.now();
  const payload: TokenPayload = {
    sub: 'sterlingbridge-executive',
    role,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };

  const headerEncoded = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadEncoded = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerEncoded}.${payloadEncoded}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const sigEncoded = toBase64Url(sig);

  return {
    token: `${signingInput}.${sigEncoded}`,
    payload,
  };
}

export function verifyBearerToken(
  token: string,
  secret: string,
  revokedJtis: Map<string, number>
): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerEncoded, payloadEncoded, sigEncoded] = parts;
  if (!headerEncoded || !payloadEncoded || !sigEncoded) return null;

  const signingInput = `${headerEncoded}.${payloadEncoded}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();

  let actualSig: Buffer;
  try {
    const padded = sigEncoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((sigEncoded.length + 3) % 4);
    actualSig = Buffer.from(padded, 'base64');
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(payloadEncoded));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.sub !== 'string' ||
    (candidate.role !== 'controller' && candidate.role !== 'analyst') ||
    typeof candidate.iat !== 'number' ||
    typeof candidate.exp !== 'number' ||
    typeof candidate.jti !== 'string'
  ) {
    return null;
  }

  if (Date.now() >= candidate.exp) return null;
  if (revokedJtis.has(candidate.jti)) return null;

  return {
    sub: candidate.sub,
    role: candidate.role,
    iat: candidate.iat,
    exp: candidate.exp,
    jti: candidate.jti,
  };
}

export class SlidingWindowLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets: Map<string, number[]>;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((ts) => ts > windowStart);

    if (active.length >= this.maxRequests) {
      const oldest = active[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      this.buckets.set(key, active);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        remaining: 0,
      };
    }

    active.push(now);
    this.buckets.set(key, active);

    // Occasional cleanup to keep memory bounded
    if (this.buckets.size > 2000) {
      for (const [bucketKey, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= windowStart)) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - active.length),
    };
  }
}
