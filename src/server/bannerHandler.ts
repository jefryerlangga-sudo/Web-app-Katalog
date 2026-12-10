/**
 * Promo banner bytes live on a public Vercel Blob store.
 * The private catalog store (BLOB_READ_WRITE_TOKEN / partshop-katalog-private)
 * is not used here. Order metadata stays in Firestore promoBanners/live.
 * Relative imports need a .ts extension.
 */
import { del, get } from '@vercel/blob';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { isMasterAdminUser } from '../config/app.ts';
import { verifyFirebaseIdToken, type FirebaseIdentity } from './firebaseIdToken.ts';

export const BANNER_PREFIX = 'promo-banners/';
export const BANNER_MAX_BYTES = 5 * 1024 * 1024;
export const BANNER_TOKEN_ENV = 'BLOB_BANNER_READ_WRITE_TOKEN';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

const EXTENSION: Record<ImageType, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export interface BannerBlobHead {
  url: string;
  pathname: string;
  contentType: string;
  size: number;
  bytes: Uint8Array;
}

export interface BannerRuntime {
  projectId?: string;
  verify: (idToken: string) => Promise<FirebaseIdentity>;
  bannerToken: string | undefined;
  privateToken: string | undefined;
  issueToken: (input: { token: string; pathname: string; contentType: string; byteSize: number }) => Promise<string>;
  readBlob: (pathname: string, token: string) => Promise<BannerBlobHead | null>;
  removeBlob: (pathname: string, token: string) => Promise<void>;
}

function json(body: { error: string } | Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function bearer(request: Request): string | null {
  const match = (request.headers.get('authorization') || '').match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export function isImageType(value: string): value is ImageType {
  return (IMAGE_TYPES as readonly string[]).includes(value);
}

export function isBannerPath(pathname: string): boolean {
  return /^promo-banners\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/.test(pathname) && !pathname.includes('..');
}

function sameBannerPath(requested: string, actual: string): boolean {
  const norm = (value: string) => value.replace(/^\/+/, '');
  const left = norm(requested);
  const right = norm(actual);
  return right === left || right.endsWith(`/${left}`);
}

export function bannerPathname(contentType: ImageType): string {
  const id = `b${Date.now().toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`;
  return `${BANNER_PREFIX}${id}${EXTENSION[contentType]}`;
}

export function imageBytesMatch(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === 'image/png') {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (contentType === 'image/gif') {
    return bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  }
  if (contentType === 'image/webp') {
    const riff = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    const webp = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    return riff && webp;
  }
  return false;
}

async function readPrefix(stream: ReadableStream<Uint8Array>, max = 16): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  try {
    while (got < max) {
      const step = await reader.read();
      if (step.done) break;
      chunks.push(step.value);
      got += step.value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const merged = new Uint8Array(Math.min(got, max));
  let offset = 0;
  for (const chunk of chunks) {
    const take = Math.min(chunk.byteLength, merged.byteLength - offset);
    merged.set(chunk.subarray(0, take), offset);
    offset += take;
    if (offset >= merged.byteLength) break;
  }
  return merged;
}

function tokenProblem(runtime: BannerRuntime): string | null {
  const banner = runtime.bannerToken?.trim();
  if (!banner) {
    return 'Toko Blob publik belum terhubung. Buat store publik dan isi BLOB_BANNER_READ_WRITE_TOKEN.';
  }
  if (runtime.privateToken && banner === runtime.privateToken.trim()) {
    return 'BLOB_BANNER_READ_WRITE_TOKEN harus toko Blob publik yang terpisah dari partshop-katalog-private.';
  }
  return null;
}

async function requireAdmin(request: Request, runtime: BannerRuntime): Promise<FirebaseIdentity | Response> {
  const idToken = bearer(request);
  if (!idToken) return json({ error: 'Masuk diperlukan' }, 401);
  let identity: FirebaseIdentity;
  try {
    identity = await runtime.verify(idToken);
  } catch {
    return json({ error: 'Sesi tidak valid' }, 401);
  }
  if (!isMasterAdminUser({ email: identity.email, emailVerified: identity.emailVerified })) {
    return json({ error: 'Hanya admin yang bisa mengubah gambar promo' }, 403);
  }
  return identity;
}

export async function handleBannerRequest(request: Request, runtime: BannerRuntime = defaultBannerRuntime()): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Metode tidak diizinkan' }, 405);
  const admin = await requireAdmin(request, runtime);
  if (admin instanceof Response) return admin;

  let body: Record<string, unknown>;
  try {
    const parsed = (await request.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json({ error: 'JSON tidak valid' }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: 'JSON tidak valid' }, 400);
  }

  const action = body.action;
  if (action === 'prepare') return prepare(body, runtime);
  if (action === 'confirm') return confirm(body, runtime);
  if (action === 'delete') return remove(body, runtime);
  return json({ error: 'Permintaan tidak valid' }, 400);
}

async function prepare(body: Record<string, unknown>, runtime: BannerRuntime): Promise<Response> {
  const blocked = tokenProblem(runtime);
  if (blocked) return json({ error: blocked }, 503);
  const contentType = String(body.contentType || '').toLowerCase();
  if (!isImageType(contentType)) return json({ error: 'Hanya gambar JPG, PNG, WEBP, atau GIF' }, 415);
  const byteSize = body.byteSize;
  if (!Number.isInteger(byteSize) || (byteSize as number) < 1 || (byteSize as number) > BANNER_MAX_BYTES) {
    return json({ error: 'Gambar maksimal 5 MB' }, 413);
  }
  const pathname = bannerPathname(contentType);
  try {
    const clientToken = await runtime.issueToken({
      token: runtime.bannerToken!.trim(),
      pathname,
      contentType,
      byteSize: byteSize as number,
    });
    return json({ pathname, clientToken, contentType });
  } catch (error) {
    console.error('banner token error', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'Gambar promo gagal disiapkan' }, 502);
  }
}

async function confirm(body: Record<string, unknown>, runtime: BannerRuntime): Promise<Response> {
  const blocked = tokenProblem(runtime);
  if (blocked) return json({ error: blocked }, 503);
  const pathname = String(body.pathname || '');
  if (!isBannerPath(pathname)) return json({ error: 'Path gambar tidak valid' }, 400);
  const token = runtime.bannerToken!.trim();
  let head: BannerBlobHead | null;
  try {
    head = await runtime.readBlob(pathname, token);
  } catch (error) {
    console.error('banner read error', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'Gambar promo gagal diperiksa' }, 502);
  }
  if (!head || !sameBannerPath(pathname, head.pathname)) {
    return json({ error: 'Gambar promo tidak ditemukan' }, 404);
  }
  const type = head.contentType.split(';')[0]?.trim().toLowerCase() || '';
  const valid = head.size > 0 && head.size <= BANNER_MAX_BYTES && imageBytesMatch(type, head.bytes);
  if (!valid) {
    await runtime.removeBlob(pathname, token).catch(() => undefined);
    return json({ error: 'Gambar bukan berkas gambar yang valid' }, 400);
  }
  return json({ url: head.url, pathname: head.pathname, contentType: type });
}

async function remove(body: Record<string, unknown>, runtime: BannerRuntime): Promise<Response> {
  const blocked = tokenProblem(runtime);
  if (blocked) return json({ error: blocked }, 503);
  const pathname = String(body.pathname || '');
  if (!isBannerPath(pathname)) return json({ error: 'Path gambar tidak valid' }, 400);
  try {
    await runtime.removeBlob(pathname, runtime.bannerToken!.trim());
  } catch (error) {
    console.error('banner delete error', error instanceof Error ? error.name : 'unknown');
    return json({ error: 'Gambar promo gagal dihapus' }, 502);
  }
  return json({ ok: true });
}

async function readPublicBlob(pathname: string, token: string): Promise<BannerBlobHead | null> {
  const result = await get(pathname, { access: 'public', token, useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const bytes = await readPrefix(result.stream);
  return {
    url: result.blob.url,
    pathname: result.blob.pathname,
    contentType: result.blob.contentType,
    size: result.blob.size,
    bytes,
  };
}

function defaultBannerRuntime(): BannerRuntime {
  return {
    verify: (idToken) => verifyFirebaseIdToken(idToken),
    get bannerToken() {
      return process.env[BANNER_TOKEN_ENV];
    },
    get privateToken() {
      return process.env.BLOB_READ_WRITE_TOKEN;
    },
    issueToken: ({ token, pathname, contentType, byteSize }) =>
      generateClientTokenFromReadWriteToken({
        token,
        pathname,
        allowedContentTypes: [contentType],
        maximumSizeInBytes: byteSize,
        addRandomSuffix: false,
        allowOverwrite: false,
        validUntil: Date.now() + 10 * 60 * 1000,
      }),
    readBlob: readPublicBlob,
    removeBlob: (pathname, token) => del(pathname, { token }),
  };
}
