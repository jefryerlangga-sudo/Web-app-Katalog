import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { handleBannerRequest, imageBytesMatch, isBannerPath, type BannerRuntime } from '../src/server/bannerHandler.ts';
import { verifyFirebaseIdToken } from '../src/server/firebaseIdToken.ts';
import { filterBannersByTier, parseBanners, replaceTierBanners } from '../src/firebase/banners.ts';

const PROJECT = 'sonic-drummer-br6mz';
const ADMIN = 'jefryerlangga@gmail.com';

async function keys(): Promise<{ privateKey: CryptoKey; getKey: JWTVerifyGetKey }> {
  const pair = await generateKeyPair('RS256');
  const jwk = await exportJWK(pair.publicKey);
  jwk.kid = 'test-key';
  jwk.alg = 'RS256';
  jwk.use = 'sig';
  return { privateKey: pair.privateKey, getKey: createLocalJWKSet({ keys: [jwk] }) };
}

async function token(
  privateKey: CryptoKey,
  claims: { email?: string; emailVerified?: boolean; audience?: string; issuer?: string; expired?: boolean }
) {
  const builder = new SignJWT({
    email: claims.email ?? ADMIN,
    email_verified: claims.emailVerified ?? true,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setSubject('admin-uid')
    .setIssuer(claims.issuer ?? `https://securetoken.google.com/${PROJECT}`)
    .setAudience(claims.audience ?? PROJECT)
    .setIssuedAt();
  if (claims.expired) builder.setExpirationTime('0s');
  else builder.setExpirationTime('1h');
  return builder.sign(privateKey);
}

function runtime(overrides: Partial<BannerRuntime> = {}): BannerRuntime {
  return {
    verify: async () => ({ uid: 'admin-uid', email: ADMIN, emailVerified: true }),
    bannerToken: 'public-store-token',
    privateToken: 'private-store-token',
    issueToken: async () => 'client-token',
    readBlob: async () => null,
    removeBlob: async () => undefined,
    ...overrides,
  };
}

function post(body: unknown, authorization = 'Bearer good') {
  return new Request('https://katalog.local/api/banners', {
    method: 'POST',
    headers: {
      authorization,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('firebase id tokens are checked against issuer, audience, and email_verified', async () => {
  const { privateKey, getKey } = await keys();
  const good = await verifyFirebaseIdToken(await token(privateKey, {}), { projectId: PROJECT, getKey });
  assert.equal(good.email, ADMIN);
  assert.equal(good.emailVerified, true);
  await assert.rejects(
    verifyFirebaseIdToken(await token(privateKey, { audience: 'other-project' }), { projectId: PROJECT, getKey })
  );
  await assert.rejects(
    verifyFirebaseIdToken(await token(privateKey, { issuer: 'https://securetoken.google.com/other' }), {
      projectId: PROJECT,
      getKey,
    })
  );
  const unverified = await verifyFirebaseIdToken(await token(privateKey, { emailVerified: false }), {
    projectId: PROJECT,
    getKey,
  });
  assert.equal(unverified.emailVerified, false);
});

test('banner upload is refused unless the verified master admin asks', async () => {
  const missing = await handleBannerRequest(post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 10 }, ''), runtime());
  assert.equal(missing.status, 401);

  const customer = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 10 }),
    runtime({ verify: async () => ({ uid: 'u', email: 'toko@example.com', emailVerified: true }) })
  );
  assert.equal(customer.status, 403);

  const unverified = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 10 }),
    runtime({ verify: async () => ({ uid: 'u', email: ADMIN, emailVerified: false }) })
  );
  assert.equal(unverified.status, 403);
});

test('prepare locks the upload to an image under 5 MB on the public banner store', async () => {
  const issued: Array<{ token: string; pathname: string; contentType: string; byteSize: number }> = [];
  const response = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/png', byteSize: 1200 }),
    runtime({
      issueToken: async (input) => {
        issued.push(input);
        return 'signed-client-token';
      },
    })
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { pathname: string; clientToken: string; contentType: string };
  assert.equal(body.clientToken, 'signed-client-token');
  assert.equal(body.contentType, 'image/png');
  assert.equal(isBannerPath(body.pathname), true);
  assert.equal(issued[0].token, 'public-store-token');
  assert.equal(issued[0].pathname, body.pathname);
  assert.equal(issued[0].byteSize, 1200);
  assert.equal(issued[0].token.includes('private-store-token'), false);

  const pdf = await handleBannerRequest(post({ action: 'prepare', contentType: 'application/pdf', byteSize: 10 }), runtime());
  assert.equal(pdf.status, 415);
  const huge = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 5 * 1024 * 1024 + 1 }),
    runtime()
  );
  assert.equal(huge.status, 413);

  const same = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 10 }),
    runtime({ bannerToken: 'shared', privateToken: 'shared' })
  );
  assert.equal(same.status, 503);
  const missingStore = await handleBannerRequest(
    post({ action: 'prepare', contentType: 'image/jpeg', byteSize: 10 }),
    runtime({ bannerToken: '  ' })
  );
  assert.equal(missingStore.status, 503);
});

test('confirm checks the image bytes and delete stays inside promo-banners', async () => {
  const removed: string[] = [];
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0x00]);
  const ok = await handleBannerRequest(
    post({ action: 'confirm', pathname: 'promo-banners/b1.jpg' }),
    runtime({
      readBlob: async () => ({
        url: 'https://example.public.blob.vercel-storage.com/promo-banners/b1.jpg',
        pathname: 'promo-banners/b1.jpg',
        contentType: 'image/jpeg',
        size: 4,
        bytes: jpeg,
      }),
      removeBlob: async (pathname) => {
        removed.push(pathname);
      },
    })
  );
  assert.equal(ok.status, 200);
  assert.equal(removed.length, 0);

  const fake = await handleBannerRequest(
    post({ action: 'confirm', pathname: 'promo-banners/b2.jpg' }),
    runtime({
      readBlob: async () => ({
        url: 'https://example.public.blob.vercel-storage.com/promo-banners/b2.jpg',
        pathname: 'promo-banners/b2.jpg',
        contentType: 'image/jpeg',
        size: 5,
        bytes: new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]),
      }),
      removeBlob: async (pathname) => {
        removed.push(pathname);
      },
    })
  );
  assert.equal(fake.status, 400);
  assert.deepEqual(removed, ['promo-banners/b2.jpg']);

  const catalog = await handleBannerRequest(
    post({ action: 'delete', pathname: 'catalog/products-v1.json' }),
    runtime({
      removeBlob: async (pathname) => {
        removed.push(pathname);
      },
    })
  );
  assert.equal(catalog.status, 400);
  assert.equal(removed.includes('catalog/products-v1.json'), false);

  const gone = await handleBannerRequest(
    post({ action: 'delete', pathname: 'promo-banners/b1.jpg' }),
    runtime({
      removeBlob: async (pathname, token) => {
        removed.push(`${token}:${pathname}`);
      },
    })
  );
  assert.equal(gone.status, 200);
  assert.equal(removed.includes('public-store-token:promo-banners/b1.jpg'), true);
});

test('image signatures and banner code do not use Firebase Storage or the private catalog token', () => {
  assert.equal(imageBytesMatch('image/jpeg', new Uint8Array([0xff, 0xd8, 0xff])), true);
  assert.equal(imageBytesMatch('image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])), true);
  assert.equal(imageBytesMatch('image/jpeg', new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false);
  assert.equal(isBannerPath('../catalog/products-v1.json'), false);
  assert.equal(isBannerPath('promo-banners/../catalog'), false);

  const client = readFileSync(new URL('../src/firebase/banners.ts', import.meta.url), 'utf8');
  const config = readFileSync(new URL('../src/firebase/config.ts', import.meta.url), 'utf8');
  const rules = readFileSync(new URL('../firebase.json', import.meta.url), 'utf8');
  const env = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.equal(client.includes('firebase/storage'), false);
  assert.equal(config.includes('getStorage'), false);
  assert.equal(rules.includes('storage.rules'), false);
  assert.match(env, /BLOB_READ_WRITE_TOKEN/);
  assert.match(env, /BLOB_BANNER_READ_WRITE_TOKEN/);
  assert.match(env, /partshop-katalog-private/);
});

test('promo banners isolate grosir and end_user slots while keeping legacy banners in grosir', () => {
  const parsed = parseBanners({
    items: [
      { id: 'legacy-1', url: 'https://cdn.example/legacy.jpg', path: 'promo-banners/legacy.jpg' },
      { id: 'grosir-2', url: 'https://cdn.example/g2.jpg', path: 'promo-banners/g2.jpg', tier: 'grosir' },
      { id: 'end-1', url: 'https://cdn.example/e1.jpg', path: 'promo-banners/e1.jpg', tier: 'end_user' },
    ],
  });

  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].tier, 'grosir');

  const grosirOnly = filterBannersByTier(parsed, 'grosir');
  const endUserOnly = filterBannersByTier(parsed, 'end_user');
  assert.deepEqual(grosirOnly.map((b) => b.id), ['legacy-1', 'grosir-2']);
  assert.deepEqual(endUserOnly.map((b) => b.id), ['end-1']);
  assert.deepEqual(filterBannersByTier(parsed, null), []);

  // Reordering/removing inside end_user leaves grosir untouched
  const afterEndEdit = replaceTierBanners(parsed, 'end_user', [
    { id: 'end-2', url: 'https://cdn.example/e2.jpg', path: 'promo-banners/e2.jpg', tier: 'end_user' },
  ]);
  assert.deepEqual(filterBannersByTier(afterEndEdit, 'grosir').map((b) => b.id), ['legacy-1', 'grosir-2']);
  assert.deepEqual(filterBannersByTier(afterEndEdit, 'end_user').map((b) => b.id), ['end-2']);
});
