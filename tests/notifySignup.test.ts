import assert from 'node:assert/strict';
import test from 'node:test';
import { handleNotifySignup, POST, MAX_SIGNUP_BODY_BYTES, SIGNUP_UID_LIMIT } from '../api/notify-signup.ts';
import { MemoryRateLimiter } from '../src/server/requestGuard.ts';

const DEFAULT_FROM = 'Partshop Katalog <onboarding@resend.dev>';

const verify = async (idToken: string) => {
  if (idToken === 'user-token') return { uid: 'uid-toko', email: 'toko@example.com', emailVerified: false };
  if (idToken === 'other-token') return { uid: 'uid-lain', email: 'lain@example.com', emailVerified: true };
  throw new Error('bad token');
};

function freshDeps() {
  return {
    verify,
    ipLimiter: new MemoryRateLimiter(1000, 60_000),
    uidLimiter: new MemoryRateLimiter(1000, 60_000),
  };
}

function signupRequest(body: string, token: string | null = 'user-token', contentType = 'application/json'): Request {
  const headers: Record<string, string> = { 'content-type': contentType, 'x-forwarded-for': '203.0.113.9' };
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request('https://katalog.local/api/notify-signup', { method: 'POST', headers, body });
}

const send = (request: Request, deps = freshDeps()) => handleNotifySignup(request, deps);

const validBody = JSON.stringify({
  uid: 'uid-toko',
  name: 'Toko Baru',
  email: 'toko@example.com',
  requestedTier: 'end_user',
  salesRepCode: 'ketut',
  salesRepName: 'Ketut Wilase',
});

async function withEnv(
  values: { key?: string; to?: string; from?: string },
  run: () => Promise<void>,
): Promise<void> {
  const previous = {
    key: process.env.RESEND_API_KEY,
    to: process.env.ADMIN_NOTIFY_EMAIL,
    from: process.env.RESEND_FROM,
  };
  const assign = (name: 'RESEND_API_KEY' | 'ADMIN_NOTIFY_EMAIL' | 'RESEND_FROM', value: string | undefined) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  assign('RESEND_API_KEY', values.key);
  assign('ADMIN_NOTIFY_EMAIL', values.to);
  assign('RESEND_FROM', values.from);
  try {
    await run();
  } finally {
    assign('RESEND_API_KEY', previous.key);
    assign('ADMIN_NOTIFY_EMAIL', previous.to);
    assign('RESEND_FROM', previous.from);
  }
}

function captureResend() {
  const bodies: Array<Record<string, unknown>> = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response('{"id":"email_1"}', { status: 200 });
  };
  return { bodies, restore: () => { globalThis.fetch = original; } };
}

test('signup mail uses the Resend test sender unless RESEND_FROM is set', async () => {
  const cap = captureResend();
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await send(signupRequest(validBody));
      assert.equal(response.status, 204);
    });
    await withEnv({ key: 're_test_secret', to: 'owner@example.com', from: 'Shop <shop@example.com>' }, async () => {
      const response = await send(signupRequest('{"name":"Toko","email":"Toko@Example.com"}'));
      assert.equal(response.status, 204);
    });
  } finally {
    cap.restore();
  }
  assert.equal(cap.bodies[0]?.from, DEFAULT_FROM);
  assert.match(String(cap.bodies[0]?.text), /Sales: Ketut Wilase \(ketut\)/);
  assert.match(String(cap.bodies[0]?.text), /Tier diminta: End User/);
  assert.equal(cap.bodies[1]?.from, 'Shop <shop@example.com>');
  assert.equal(JSON.stringify(cap.bodies).includes('re_test_secret'), false);
});

test('requests without a valid Firebase ID token are rejected before any email', async () => {
  const cap = captureResend();
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      assert.equal((await send(signupRequest(validBody, null))).status, 401);
      assert.equal((await send(signupRequest(validBody, 'forged'))).status, 401);
      // The production entry points verify against Google and reject a forged token.
      assert.equal((await POST(signupRequest(validBody, 'forged.token.value'))).status, 401);
    });
  } finally {
    cap.restore();
  }
  assert.equal(cap.bodies.length, 0);
});

test('a signed-in user cannot announce someone else\'s signup', async () => {
  const cap = captureResend();
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const spoofEmail = await send(signupRequest(JSON.stringify({ email: 'korban@example.com', name: 'X' })));
      assert.equal(spoofEmail.status, 403);
      const spoofUid = await send(signupRequest(JSON.stringify({ email: 'toko@example.com', uid: 'uid-lain' })));
      assert.equal(spoofUid.status, 403);
      const otherUser = await send(signupRequest(validBody, 'other-token'));
      assert.equal(otherUser.status, 403);
    });
  } finally {
    cap.restore();
  }
  assert.equal(cap.bodies.length, 0);
});

test('oversized, malformed, and unexpected payloads are rejected', async () => {
  const cap = captureResend();
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      assert.equal((await send(signupRequest('{'))).status, 400);
      assert.equal((await send(signupRequest('[]'))).status, 400);
      assert.equal((await send(signupRequest('{"email":123}'))).status, 400);
      assert.equal((await send(signupRequest('{"name":"Toko"}'))).status, 400);
      assert.equal((await send(signupRequest(JSON.stringify({ email: 'toko@example.com', requestedTier: 'admin' })))).status, 400);
      assert.equal((await send(signupRequest(JSON.stringify({ email: 'toko@example.com', role: 'admin' })))).status, 400);
      assert.equal((await send(signupRequest(JSON.stringify({ email: 'toko@example.com', name: 'a'.repeat(5000) })))).status, 413);
      const big = JSON.stringify({ email: 'toko@example.com', name: 'x'.repeat(MAX_SIGNUP_BODY_BYTES) });
      assert.equal((await send(signupRequest(big))).status, 413);
      assert.equal((await send(signupRequest(validBody, 'user-token', 'text/plain'))).status, 415);
      const get = new Request('https://katalog.local/api/notify-signup', { method: 'GET' });
      assert.equal((await send(get)).status, 405);
    });
  } finally {
    cap.restore();
  }
  assert.equal(cap.bodies.length, 0);
});

test('control characters in fields cannot add lines to the email', async () => {
  const cap = captureResend();
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await send(signupRequest(JSON.stringify({ email: 'toko@example.com', name: 'Toko\nBcc: x@example.com' })));
      assert.equal(response.status, 204);
    });
  } finally {
    cap.restore();
  }
  assert.equal(String(cap.bodies[0]?.subject).includes('\n'), false);
});

test('repeated signups from one account are rate limited', async () => {
  const cap = captureResend();
  const deps = { verify, ipLimiter: new MemoryRateLimiter(1000, 60_000), uidLimiter: new MemoryRateLimiter(SIGNUP_UID_LIMIT, 60_000) };
  const statuses: number[] = [];
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      for (let i = 0; i < SIGNUP_UID_LIMIT + 1; i += 1) {
        statuses.push((await send(signupRequest(validBody), deps)).status);
      }
    });
  } finally {
    cap.restore();
  }
  assert.deepEqual(statuses.slice(0, SIGNUP_UID_LIMIT), Array(SIGNUP_UID_LIMIT).fill(204));
  assert.equal(statuses[SIGNUP_UID_LIMIT], 429);
});

test('a rejected Resend send is logged and is not a success', async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const logs: string[] = [];
  console.error = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
  globalThis.fetch = async () => new Response('{"message":"domain is not verified"}', { status: 403 });
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await send(signupRequest('{"name":"Toko","email":"toko@example.com"}'));
      assert.equal(response.status, 403);
      assert.equal(await response.text(), '');
    });
    await withEnv({ key: '', to: '' }, async () => {
      const response = await send(signupRequest('{"name":"Toko","email":"toko@example.com"}'));
      assert.equal(response.status, 503);
    });
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await send(signupRequest('{'));
      assert.equal(response.status, 400);
    });
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
  const text = logs.join('\n');
  assert.match(text, /403/);
  assert.match(text, /domain is not verified/);
  assert.match(text, /503/);
  assert.match(text, /400/);
  assert.equal(text.includes('re_test_secret'), false);
});
