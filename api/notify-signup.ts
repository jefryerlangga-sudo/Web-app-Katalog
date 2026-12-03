/**
 * Emails the shop when a new account is waiting for approval.
 * RESEND_FROM overrides the sender. The default is Resend's shared test
 * address, which works on a free account with no verified domain when the
 * message goes to that account's owner.
 * Failures return a non-2xx status and are logged without the API key.
 * The signup client ignores this response, so registration still completes.
 */
interface SignupBody {
  name?: string;
  email?: string;
  requestedTier?: string;
  createdAt?: string;
  salesRepCode?: string;
  salesRepName?: string;
}

const DEFAULT_FROM = 'Partshop Katalog <onboarding@resend.dev>';

function logged(status: number, message: string): Response {
  const key = process.env.RESEND_API_KEY || '';
  const safe = key ? message.split(key).join('[redacted]') : message;
  console.error(`notify-signup ${status}: ${safe}`);
  return new Response(null, { status });
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.RESEND_API_KEY || '';
  const to = process.env.ADMIN_NOTIFY_EMAIL || '';
  if (!key || !to) {
    return logged(503, 'RESEND_API_KEY or ADMIN_NOTIFY_EMAIL is not set');
  }

  let body: SignupBody = {};
  try {
    body = (await request.json()) as SignupBody;
  } catch {
    return logged(400, 'invalid JSON body');
  }

  const name = String(body.name || 'Pelanggan').slice(0, 120);
  const email = String(body.email || '').slice(0, 120);
  const tier = body.requestedTier === 'end_user' ? 'End User' : 'Grosir';
  const when = String(body.createdAt || new Date().toISOString());
  const salesCode = String(body.salesRepCode || 'jefry').slice(0, 32);
  const salesName = String(body.salesRepName || salesCode).slice(0, 80);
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
        subject: `Akun baru menunggu: ${name}`,
        text: `Ada pendaftaran baru di Partshop.Katalog.\n\nNama: ${name}\nEmail: ${email}\nWaktu: ${when}\nTier diminta: ${tier}\nSales: ${salesName} (${salesCode})\n\nSetujui di halaman admin: ${link}`,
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

export default { fetch: POST };
