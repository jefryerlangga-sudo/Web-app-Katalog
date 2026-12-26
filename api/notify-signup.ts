/**
 * Emails the shop when a new account is waiting for approval.
 * RESEND_FROM overrides the sender. The default is Resend's shared test
 * address, which works on a free account with no verified domain when the
 * message goes to that account's owner.
 * Failures return a non-2xx status and are logged without the API key.
 * The signup client ignores this response, so registration still completes.
 *
 * Only the newly signed-up user may trigger their own notification: the request
 * must carry that user's verified Firebase ID token, and the email (and uid,
 * when sent) in the body must match the token. Requests are rate limited per IP
 * and per uid, and the body is capped and validated.
 * Relative imports need a .ts extension. Vercel compiles each file on its own.
 */
import { verifyFirebaseIdToken } from '../src/server/firebaseIdToken.ts';
import {
  MemoryRateLimiter,
  bearerToken,
  clientIp,
  isJsonContentType,
  readLimitedBody,
  type TokenVerifier,
} from '../src/server/requestGuard.ts';

interface SignupBody {
  uid?: unknown;
  name?: unknown;
  email?: unknown;
  requestedTier?: unknown;
  createdAt?: unknown;
  salesRepCode?: unknown;
  salesRepName?: unknown;
}

export interface NotifySignupDeps {
  verify?: TokenVerifier;
  ipLimiter?: MemoryRateLimiter;
  uidLimiter?: MemoryRateLimiter;
}

/** Small signup payload; anything bigger is rejected before parsing. */
export const MAX_SIGNUP_BODY_BYTES = 4 * 1024;
const WINDOW_MS = 10 * 60_000;
/** Per IP per 10 minutes (shared networks can hold several signups). */
export const SIGNUP_IP_LIMIT = 10;
/** Per signed-up account per 10 minutes. One signup sends one email. */
export const SIGNUP_UID_LIMIT = 3;

const defaultIpLimiter = new MemoryRateLimiter(SIGNUP_IP_LIMIT, WINDOW_MS);
const defaultUidLimiter = new MemoryRateLimiter(SIGNUP_UID_LIMIT, WINDOW_MS);

const DEFAULT_FROM = 'Partshop Katalog <onboarding@resend.dev>';
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const ALLOWED_KEYS = new Set(['uid', 'name', 'email', 'requestedTier', 'createdAt', 'salesRepCode', 'salesRepName']);

function logged(status: number, message: string): Response {
  const key = process.env.RESEND_API_KEY || '';
  const safe = key ? message.split(key).join('[redacted]') : message;
  console.error(`notify-signup ${status}: ${safe}`);
  return new Response(null, { status });
}

function optionalString(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) return null;
  // Strip control characters so nothing can forge extra lines in the email.
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

export async function handleNotifySignup(request: Request, deps: NotifySignupDeps = {}): Promise<Response> {
  if (request.method !== 'POST') return new Response(null, { status: 405 });

  const ipLimiter = deps.ipLimiter ?? defaultIpLimiter;
  const uidLimiter = deps.uidLimiter ?? defaultUidLimiter;
  if (!ipLimiter.hit(`ip:${clientIp(request)}`)) return logged(429, 'rate limited by IP');

  const token = bearerToken(request);
  if (!token) return logged(401, 'missing bearer token');
  let identity;
  try {
    identity = await (deps.verify ?? ((idToken: string) => verifyFirebaseIdToken(idToken)))(token);
  } catch {
    return logged(401, 'invalid bearer token');
  }
  if (!identity.uid) return logged(401, 'token without uid');

  if (!uidLimiter.hit(`uid:${identity.uid}`)) return logged(429, 'rate limited by uid');

  if (!isJsonContentType(request.headers.get('content-type'))) return logged(415, 'content-type must be JSON');
  const body = await readLimitedBody(request, MAX_SIGNUP_BODY_BYTES);
  if (!body.ok) return logged(body.status, body.status === 413 ? 'body too large' : 'unreadable body');

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.raw);
  } catch {
    return logged(400, 'invalid JSON body');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return logged(400, 'body must be an object');
  const input = parsed as SignupBody & Record<string, unknown>;
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) return logged(400, 'unexpected field');
  }

  const name = optionalString(input.name, 120);
  const email = optionalString(input.email, 120);
  const uid = optionalString(input.uid, 128);
  const createdAt = optionalString(input.createdAt, 40);
  const salesCode = optionalString(input.salesRepCode, 32);
  const salesName = optionalString(input.salesRepName, 80);
  if (name === null || email === null || uid === null || createdAt === null || salesCode === null || salesName === null) {
    return logged(400, 'invalid field');
  }
  if (!email || !EMAIL_RE.test(email)) return logged(400, 'invalid email');
  const tierRaw = input.requestedTier;
  if (tierRaw !== undefined && tierRaw !== null && tierRaw !== '' && tierRaw !== 'grosir' && tierRaw !== 'end_user') {
    return logged(400, 'invalid requestedTier');
  }

  // The caller may only announce their own signup.
  if (email.toLowerCase() !== identity.email.trim().toLowerCase()) return logged(403, 'email does not match token');
  if (uid && uid !== identity.uid) return logged(403, 'uid does not match token');

  const key = process.env.RESEND_API_KEY || '';
  const to = process.env.ADMIN_NOTIFY_EMAIL || '';
  if (!key || !to) {
    return logged(503, 'RESEND_API_KEY or ADMIN_NOTIFY_EMAIL is not set');
  }

  const displayName = name || 'Pelanggan';
  const tier = tierRaw === 'end_user' ? 'End User' : 'Grosir';
  const when = createdAt || new Date().toISOString();
  const code = salesCode || 'jefry';
  const sales = salesName || code;
  const from = process.env.RESEND_FROM || DEFAULT_FROM;
  const link = 'https://portaltech-katalog.vercel.app/';

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Akun baru menunggu: ${displayName}`,
        text: `Ada pendaftaran baru di Partshop.Katalog.\n\nNama: ${displayName}\nEmail: ${email}\nWaktu: ${when}\nTier diminta: ${tier}\nSales: ${sales} (${code})\n\nSetujui di halaman admin: ${link}`,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      return logged(response.status >= 400 ? response.status : 502, `Resend ${response.status} ${detail}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'request failed';
    return logged(502, message);
  }
  return new Response(null, { status: 204 });
}

export function POST(request: Request): Promise<Response> {
  return handleNotifySignup(request);
}

export default {
  fetch(request: Request): Promise<Response> {
    return handleNotifySignup(request);
  },
};
