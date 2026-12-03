/**
 * Emails the shop when a new account is waiting for approval.
 * Skips quietly unless RESEND_API_KEY and ADMIN_NOTIFY_EMAIL are set.
 * Optional RESEND_FROM, default notifications@portaltech-katalog.vercel.app.
 */
interface SignupBody {
  name?: string;
  email?: string;
  requestedTier?: string;
  createdAt?: string;
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.RESEND_API_KEY || '';
  const to = process.env.ADMIN_NOTIFY_EMAIL || '';
  if (!key || !to) return new Response(null, { status: 204 });

  let body: SignupBody = {};
  try {
    body = (await request.json()) as SignupBody;
  } catch {
    return new Response(null, { status: 204 });
  }

  const name = String(body.name || 'Pelanggan').slice(0, 120);
  const email = String(body.email || '').slice(0, 120);
  const tier = body.requestedTier === 'end_user' ? 'End User' : 'Grosir';
  const when = String(body.createdAt || new Date().toISOString());
  const from = process.env.RESEND_FROM || 'Partshop Katalog <notifications@portaltech-katalog.vercel.app>';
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
        text: `Ada pendaftaran baru di Partshop.Katalog.\n\nNama: ${name}\nEmail: ${email}\nWaktu: ${when}\nTier diminta: ${tier}\n\nSetujui di halaman admin: ${link}`,
      }),
    });
    if (!response.ok) return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 204 });
  }
  return new Response(null, { status: 204 });
}

export default { fetch: POST };
