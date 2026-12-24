import crypto from 'crypto';
import type { RequestHandler } from 'express';
import type { IncomingMessage } from 'http';

// Remove dangerous control chars and bidirectional spoofing overrides
const CONTROL_BIDI_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .normalize('NFC')
    .replace(CONTROL_BIDI_RE, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export function hashIpAddress(ip: string, salt: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}::${ip.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 24);
}

// Security headers middleware tailored for iframe-friendly web previews + production
// Deliberately omits X-Frame-Options and restrictive frame-ancestors so embedded previews work cleanly.
export const securityHeadersMiddleware: RequestHandler = (_req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://accounts.google.com"
    : "'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://accounts.google.com";
  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' ws: wss: https:",
    "frame-src 'self' https://gen-lang-client-0961280142.firebaseapp.com https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com https://*.firebaseapp.com",
  ].join('; ');

  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.removeHeader('X-Powered-By');
  next();
};

export const apiSecurityHeadersMiddleware: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  next();
};

function getHeaderHost(val: string | string[] | undefined): string {
  if (typeof val === 'string') return val.split(',')[0].trim().toLowerCase();
  if (Array.isArray(val) && val[0]) return val[0].split(',')[0].trim().toLowerCase();
  return '';
}

export function isAllowedOrigin(req: IncomingMessage): boolean {
  const rawOrigin = req.headers.origin;
  if (!rawOrigin || typeof rawOrigin !== 'string') return true;
  if (rawOrigin === 'null') return false;
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const originHost = parsed.host.toLowerCase();
    const originHostname = parsed.hostname.toLowerCase();

    const allowedHosts = new Set<string>();
    const reqHost = getHeaderHost(req.headers.host);
    const fwdHost = getHeaderHost(req.headers['x-forwarded-host']);
    if (reqHost) allowedHosts.add(reqHost);
    if (fwdHost) allowedHosts.add(fwdHost);

    const appUrl = process.env.APP_URL?.trim();
    if (appUrl && /^https?:\/\//i.test(appUrl)) {
      try {
        allowedHosts.add(new URL(appUrl).host.toLowerCase());
      } catch {
        // ignore invalid APP_URL
      }
    }

    if (allowedHosts.has(originHost)) return true;

    // Allow matching localhost/loopback port variations only in non-production
    if (process.env.NODE_ENV !== 'production') {
      const isLoopback = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '::1';
      if (isLoopback(originHostname)) {
        for (const h of allowedHosts) {
          const allowedName = h.split(':')[0];
          if (isLoopback(allowedName)) return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

export const strictOriginMiddleware: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    if (origin && isAllowedOrigin(req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-User-Token, X-Expat-Pass, X-Launch-Pass'
      );
      res.setHeader('Access-Control-Max-Age', '600');
      res.status(204).end();
      return;
    }
    res.status(403).json({ ok: false, message: 'مصدر الطلب غير مصرح به.' });
    return;
  }

  if (origin && !isAllowedOrigin(req)) {
    res.status(403).json({ ok: false, message: 'تم رفض الطلب لأسباب أمنية (مصدر غير موثوق).' });
    return;
  }

  if (origin && isAllowedOrigin(req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  next();
};

interface RateBucket {
  timestamps: number[];
  blockedUntil: number;
}

export class SlidingWindowLimiter {
  private buckets = new Map<string, RateBucket>();
  private readonly maxHits: number;
  private readonly windowMs: number;
  private readonly blockMs: number;

  constructor(maxHits: number, windowMs: number, blockMs = 0) {
    this.maxHits = maxHits;
    this.windowMs = windowMs;
    this.blockMs = blockMs;
  }

  check(key: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [], blockedUntil: 0 };
      this.buckets.set(key, bucket);
    }

    if (bucket.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)),
        remaining: 0,
      };
    }

    const cutoff = now - this.windowMs;
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= this.maxHits) {
      if (this.blockMs > 0) {
        bucket.blockedUntil = now + this.blockMs;
      }
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((this.blockMs || this.windowMs) / 1000)),
        remaining: 0,
      };
    }

    bucket.timestamps.push(now);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxHits - bucket.timestamps.length),
    };
  }

  isBlocked(key: string): { blocked: boolean; retryAfterSec: number } {
    const bucket = this.buckets.get(key);
    if (!bucket) return { blocked: false, retryAfterSec: 0 };
    const now = Date.now();
    if (bucket.blockedUntil > now) {
      return {
        blocked: true,
        retryAfterSec: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)),
      };
    }
    return { blocked: false, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  cleanup(): void {
    const now = Date.now();
    const cutoff = now - this.windowMs * 2;
    for (const [k, b] of this.buckets.entries()) {
      const hasRecent = b.timestamps.some((ts) => ts > cutoff);
      if (!hasRecent && b.blockedUntil <= now) {
        this.buckets.delete(k);
      }
    }
  }
}

export class MessageFloodGuard {
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private history = new Map<string, Array<{ ts: number; norm: string }>>();

  constructor(maxPerWindow = 6, windowMs = 4000) {
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
  }

  inspect(clientId: string, text: string): {
    allowed: boolean;
    reason?: 'FLOOD' | 'DUPLICATE';
    message?: string;
  } {
    const now = Date.now();
    const norm = text.trim().toLowerCase().replace(/\s+/g, ' ');
    const cutoff = now - this.windowMs;
    const prev = (this.history.get(clientId) || []).filter((entry) => entry.ts > cutoff);

    if (prev.length >= this.maxPerWindow) {
      return {
        allowed: false,
        reason: 'FLOOD',
        message: 'أرسلت رسائل بسرعة عالية. تمهّل قليلاً للحفاظ على هدوء الجلسة.',
      };
    }

    const recentDupes = prev.filter((entry) => entry.norm === norm && norm.length >= 3).length;
    if (recentDupes >= 2) {
      return {
        allowed: false,
        reason: 'DUPLICATE',
        message: 'تم منع تكرار نفس الرسالة عدة مرات متتالية.',
      };
    }

    prev.push({ ts: now, norm });
    this.history.set(clientId, prev);
    return { allowed: true };
  }

  clearClient(clientId: string): void {
    this.history.delete(clientId);
  }
}
