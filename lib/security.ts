import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveSafeAppOrigin, verifyFirebaseBearerToken } from './stripe.ts';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number) {
  if (rateBuckets.size < 1500) return;
  for (const [key, entry] of rateBuckets.entries()) {
    if (entry.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
}

export function applySecurityHeaders(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
}

export function applyApiSecurityHeaders(res: ServerResponse) {
  applySecurityHeaders(res);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

export function getClientIp(req: IncomingMessage): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : xff;
  if (typeof raw === 'string' && raw.trim()) {
    const first = raw.split(',')[0]?.trim();
    if (first && first.length <= 64) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(
  req: IncomingMessage,
  scope: string,
  maxRequests = 25,
  windowMs = 60_000
): { remaining: number; retryAfterSec: number } {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const key = `${scope}:${getClientIp(req)}`;
  const existing = rateBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { remaining: maxRequests - 1, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new Error(
      `RATE_LIMIT:${retryAfterSec}:Limite temporário de requisições atingido. Aguarde ${retryAfterSec}s e tente novamente.`
    );
  }

  existing.count += 1;
  return {
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSec: 0,
  };
}

export function assertSafeApiOrigin(req: IncomingMessage): void {
  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== 'string') {
    return;
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(originHeader).origin;
  } catch {
    throw new Error('FORBIDDEN: Cabeçalho Origin inválido.');
  }

  const allowedOrigins = new Set<string>();
  allowedOrigins.add(resolveSafeAppOrigin(req));

  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) {
    try {
      allowedOrigins.add(new URL(envUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost || req.headers.host;

  if (hostHeader && /^[a-zA-Z0-9.:-]+$/.test(hostHeader)) {
    allowedOrigins.add(`https://${hostHeader}`);
    if (hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1')) {
      allowedOrigins.add(`http://${hostHeader}`);
    }
  }

  if (!allowedOrigins.has(parsedOrigin)) {
    throw new Error('FORBIDDEN: Origem da requisição não autorizada.');
  }
}

export function safeJsonParse<T = Record<string, unknown>>(raw: string): T {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  }) as T;
}

export async function readBoundedJsonBody(
  req: IncomingMessage & { body?: unknown },
  maxBytes = 65_536
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE: Corpo da requisição excede o limite permitido.');
    }
    return safeJsonParse<Record<string, unknown>>(serialized);
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE: Corpo da requisição excede o limite permitido.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};

  let parsed: unknown;
  try {
    parsed = safeJsonParse<unknown>(raw);
  } catch {
    throw new Error('BAD_REQUEST: JSON inválido na requisição.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('BAD_REQUEST: O corpo da requisição deve ser um objeto JSON.');
  }

  return parsed as Record<string, unknown>;
}

export function sanitizePlainText(
  value: unknown,
  maxLength: number,
  fallback = ''
): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export async function verifyOptionalFirebaseBearerToken(
  authHeader: string | undefined
) {
  if (!authHeader) return null;
  return verifyFirebaseBearerToken(authHeader);
}

export function mapSecurityErrorResponse(
  res: ServerResponse,
  error: unknown
): { statusCode: number; message: string; retryAfterSec?: number } {
  const raw = error instanceof Error ? error.message : 'Erro interno.';

  if (raw.startsWith('RATE_LIMIT:')) {
    const parts = raw.split(':');
    const retryAfterSec = Number(parts[1]) || 30;
    const msg = parts.slice(2).join(':') || 'Limite temporário atingido.';
    res.setHeader('Retry-After', String(retryAfterSec));
    return { statusCode: 429, message: msg, retryAfterSec };
  }
  if (raw.startsWith('UNAUTHORIZED:')) {
    return { statusCode: 401, message: raw.replace('UNAUTHORIZED:', '').trim() };
  }
  if (raw.startsWith('FORBIDDEN:')) {
    return { statusCode: 403, message: raw.replace('FORBIDDEN:', '').trim() };
  }
  if (raw.startsWith('NOT_FOUND:')) {
    return { statusCode: 404, message: raw.replace('NOT_FOUND:', '').trim() };
  }
  if (raw.startsWith('PAYLOAD_TOO_LARGE:')) {
    return {
      statusCode: 413,
      message: raw.replace('PAYLOAD_TOO_LARGE:', '').trim(),
    };
  }
  if (raw.startsWith('BAD_REQUEST:')) {
    return { statusCode: 400, message: raw.replace('BAD_REQUEST:', '').trim() };
  }
  return { statusCode: 500, message: raw };
}
