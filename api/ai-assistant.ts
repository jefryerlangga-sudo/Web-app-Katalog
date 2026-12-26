/**
 * Vercel Node function for POST /api/ai-assistant.
 * Answers, the 512kb ceiling, and the server-only xAI key match the Express route.
 * XAI_API_KEY is read from the function environment by runtimeFromEnv.
 *
 * Requires a verified Firebase ID token (Authorization: Bearer <token>).
 * Rate limited per IP and per uid (30 per minute). The body is capped at 512kb
 * and validated. The catalog snapshot is reduced to public fields, so
 * wholesalePrice / productAdmin never reach the model or the response.
 * Relative imports need a .ts extension. Vercel compiles each file on its own.
 */
import {
  handleAiAssistantQuery,
  MAX_AI_BODY_BYTES,
  runtimeFromEnv,
  type AiRuntime,
} from '../src/server/aiHandler.ts';
import { verifyFirebaseIdToken } from '../src/server/firebaseIdToken.ts';
import {
  MemoryRateLimiter,
  bearerToken,
  clientIp,
  isJsonContentType,
  readLimitedBody,
  type TokenVerifier,
} from '../src/server/requestGuard.ts';

type AssistantQuery = (reqBody: unknown, runtime: AiRuntime) => Promise<string>;

export interface AiEndpointOptions {
  verify?: TokenVerifier;
  ipLimiter?: MemoryRateLimiter;
  uidLimiter?: MemoryRateLimiter;
}

/** Requests per minute, per IP and per signed-in uid. */
export const AI_RATE_LIMIT_PER_MINUTE = 30;
const defaultIpLimiter = new MemoryRateLimiter(AI_RATE_LIMIT_PER_MINUTE, 60_000);
const defaultUidLimiter = new MemoryRateLimiter(AI_RATE_LIMIT_PER_MINUTE, 60_000);

const MAX_PROMPT_CHARS = 2000;
const MAX_CATALOG_ITEMS = 2000;

function jsonResponse(body: { text: string } | { error: string }, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * Same rules as Express `express.json`: an empty JSON body is `{}`,
 * and strict mode only accepts an object or an array.
 */
function parseJsonPayload(raw: string): { ok: true; value: unknown } | { ok: false } {
  if (raw.length === 0) return { ok: true, value: {} };
  const first = /^\s*([^\s])/u.exec(raw)?.[1] ?? '';
  if (first !== '{' && first !== '[') return { ok: false };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function validPayload(payload: unknown): payload is Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  if (body.prompt !== undefined && body.prompt !== null && typeof body.prompt !== 'string') return false;
  if (typeof body.prompt === 'string' && body.prompt.length > MAX_PROMPT_CHARS * 4) return false;
  if (body.catalogContext !== undefined && body.catalogContext !== null) {
    if (!Array.isArray(body.catalogContext) || body.catalogContext.length > MAX_CATALOG_ITEMS) return false;
  }
  if (body.viewMode !== undefined && body.viewMode !== null && typeof body.viewMode !== 'string') return false;
  return true;
}

export async function handleAiAssistantRequest(
  request: Request,
  runtime: AiRuntime = runtimeFromEnv(),
  query: AssistantQuery = handleAiAssistantQuery,
  options: AiEndpointOptions = {}
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak diizinkan' }, 405);
  }

  const ipLimiter = options.ipLimiter ?? defaultIpLimiter;
  if (!ipLimiter.hit(`ip:${clientIp(request)}`)) {
    return jsonResponse({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' }, 429);
  }

  const token = bearerToken(request);
  if (!token) return jsonResponse({ error: 'Masuk diperlukan' }, 401);
  let uid = '';
  try {
    const identity = await (options.verify ?? ((idToken: string) => verifyFirebaseIdToken(idToken)))(token);
    uid = identity.uid;
  } catch {
    return jsonResponse({ error: 'Sesi tidak valid' }, 401);
  }
  if (!uid) return jsonResponse({ error: 'Sesi tidak valid' }, 401);

  const uidLimiter = options.uidLimiter ?? defaultUidLimiter;
  if (!uidLimiter.hit(`uid:${uid}`)) {
    return jsonResponse({ error: 'Terlalu banyak permintaan. Coba lagi sebentar.' }, 429);
  }

  const body = await readLimitedBody(request, MAX_AI_BODY_BYTES);
  if (!body.ok) {
    return body.status === 413
      ? jsonResponse({ error: 'Permintaan terlalu besar' }, 413)
      : jsonResponse({ error: 'JSON tidak valid' }, 400);
  }
  const raw = body.raw;

  let payload: unknown = {};
  if (isJsonContentType(request.headers.get('content-type'))) {
    const parsed = parseJsonPayload(raw);
    if (!parsed.ok) return jsonResponse({ error: 'JSON tidak valid' }, 400);
    payload = parsed.value;
  }
  if (!validPayload(payload)) return jsonResponse({ error: 'Permintaan tidak valid' }, 400);

  try {
    const text = await query(payload, runtime);
    return jsonResponse({ text });
  } catch {
    console.error('AI assistant error');
    return jsonResponse({ error: 'Asisten sedang tidak tersedia' }, 500);
  }
}

export function POST(request: Request): Promise<Response> {
  return handleAiAssistantRequest(request);
}

export default {
  fetch(request: Request): Promise<Response> {
    return handleAiAssistantRequest(request);
  },
};
