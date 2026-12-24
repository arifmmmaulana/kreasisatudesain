import type { APIRoute } from 'astro';
import {
  DEFAULT_SITE_MEDIA,
  getSiteMediaSettings,
  updateSiteMediaSettings,
  type SiteMediaSettings,
} from '@/lib/db';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const GET: APIRoute = async ({ locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const settings = await getSiteMediaSettings(db);
  return new Response(
    JSON.stringify({
      ...settings,
      defaults: DEFAULT_SITE_MEDIA,
    }),
    { headers: JSON_HEADERS }
  );
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Body JSON tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const updates: Partial<SiteMediaSettings> = {};
  if (typeof body.home_hero_video === 'string') updates.home_hero_video = body.home_hero_video;
  if (typeof body.home_hero_poster === 'string') updates.home_hero_poster = body.home_hero_poster;
  if (typeof body.about_hero_video === 'string') updates.about_hero_video = body.about_hero_video;
  if (typeof body.about_hero_poster === 'string') updates.about_hero_poster = body.about_hero_poster;

  try {
    const settings = await updateSiteMediaSettings(db, updates);
    return new Response(
      JSON.stringify({
        ...settings,
        defaults: DEFAULT_SITE_MEDIA,
      }),
      { headers: JSON_HEADERS }
    );
  } catch (err) {
    console.error('Failed to update site_settings:', err);
    return new Response(
      JSON.stringify({
        error: 'Gagal menyimpan pengaturan media. Pastikan migrasi D1 terbaru sudah diterapkan.',
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
