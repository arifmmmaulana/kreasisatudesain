import type { APIRoute } from 'astro';
import { verifyPassword, createSession } from '@/lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const env = locals.runtime?.env;
  if (!env?.ADMIN_USERNAME || !env?.ADMIN_PASSWORD_HASH || !env?.SESSION_SECRET) {
    return new Response(
      JSON.stringify({
        error: 'Konfigurasi admin belum lengkap (ADMIN_USERNAME, ADMIN_PASSWORD_HASH, atau SESSION_SECRET belum diatur)',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Format request tidak valid' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password || username !== env.ADMIN_USERNAME) {
    return new Response(JSON.stringify({ error: 'Username atau password salah' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const valid = await verifyPassword(password, env.ADMIN_PASSWORD_HASH);
  if (!valid) {
    return new Response(JSON.stringify({ error: 'Username atau password salah' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const isHttps = new URL(request.url).protocol === 'https:';
  const token = await createSession(username, env.SESSION_SECRET);
  cookies.set('session', token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
