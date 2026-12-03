import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../api/notify-signup.ts';

const DEFAULT_FROM = 'Partshop Katalog <onboarding@resend.dev>';

function signupRequest(body: string): Request {
  return new Request('https://katalog.local/api/notify-signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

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

test('signup mail uses the Resend test sender unless RESEND_FROM is set', async () => {
  const bodies: Array<Record<string, unknown>> = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response('{"id":"email_1"}', { status: 200 });
  };
  try {
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await POST(signupRequest(JSON.stringify({
        name: 'Toko Baru',
        email: 'toko@example.com',
        requestedTier: 'end_user',
        salesRepCode: 'ketut',
        salesRepName: 'Ketut Wilase',
      })));
      assert.equal(response.status, 204);
    });
    await withEnv({ key: 're_test_secret', to: 'owner@example.com', from: 'Shop <shop@example.com>' }, async () => {
      const response = await POST(signupRequest('{"name":"Toko"}'));
      assert.equal(response.status, 204);
    });
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(bodies[0]?.from, DEFAULT_FROM);
  assert.match(String(bodies[0]?.text), /Sales: Ketut Wilase \(ketut\)/);
  assert.equal(bodies[1]?.from, 'Shop <shop@example.com>');
  assert.equal(JSON.stringify(bodies).includes('re_test_secret'), false);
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
      const response = await POST(signupRequest('{"name":"Toko","email":"toko@example.com"}'));
      assert.equal(response.status, 403);
    });
    await withEnv({ key: '', to: '' }, async () => {
      const response = await POST(signupRequest('{"name":"Toko"}'));
      assert.equal(response.status, 503);
    });
    await withEnv({ key: 're_test_secret', to: 'owner@example.com' }, async () => {
      const response = await POST(signupRequest('{'));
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
