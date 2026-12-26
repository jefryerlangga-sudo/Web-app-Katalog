/**
 * Shared guards for the Vercel API functions: bearer parsing, client IP,
 * an in-memory fixed-window rate limiter, and a byte-limited body reader.
 * In-memory limits are per function instance (serverless instances do not share
 * memory), so they slow abuse down rather than enforce a global quota.
 * Relative imports need a .ts extension. Vercel compiles each file on its own.
 */
import type { FirebaseIdentity } from './firebaseIdToken.ts';

export type TokenVerifier = (idToken: string) => Promise<FirebaseIdentity>;

const BEARER = /^Bearer\s+(\S+)$/i;

export function bearerToken(request: Request): string | null {
  const match = (request.headers.get('authorization') || '').match(BEARER);
  return match?.[1] ?? null;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '';
  const first = forwarded.split(',')[0]?.trim() ?? '';
  return first.slice(0, 64) || 'unknown';
}

interface Bucket {
  count: number;
  resetAt: number;
}

export class MemoryRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private readonly maxKeys = 10_000
  ) {}

  /** Returns true when the key is still within its limit for the current window. */
  hit(key: string, now = Date.now()): boolean {
    if (this.limit <= 0) return true;
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (this.buckets.size >= this.maxKeys) this.prune(now);
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (bucket.count >= this.limit) return false;
    bucket.count += 1;
    return true;
  }

  private prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
    // Still full of live windows: drop the oldest inserted keys.
    while (this.buckets.size >= this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) break;
      this.buckets.delete(oldest);
    }
  }
}

export type LimitedBody =
  | { ok: true; raw: string }
  | { ok: false; status: 400 | 413 };

/** Reads the body without trusting Content-Length alone. */
export async function readLimitedBody(request: Request, maxBytes: number): Promise<LimitedBody> {
  const declared = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };
  if (!request.body) return { ok: true, raw: '' };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, raw: new TextDecoder().decode(joined) };
}

export function isJsonContentType(header: string | null): boolean {
  const media = (header ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  return media === 'application/json' || media.endsWith('+json');
}
