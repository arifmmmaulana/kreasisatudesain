import type { APIRoute } from 'astro';
import { getProject, updateProject, deleteProject } from '@/lib/db';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const GET: APIRoute = async ({ params, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const project = await getProject(db, params.id!);
  if (!project) {
    return new Response(JSON.stringify({ error: 'Proyek tidak ditemukan' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }
  return new Response(JSON.stringify(project), { headers: JSON_HEADERS });
};

export const PUT: APIRoute = async ({ params, request, locals }) => {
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

  const updates: Record<string, string> = {};
  if (typeof body.title === 'string') updates.title = body.title.trim();
  if (typeof body.category === 'string') updates.category = body.category.trim();
  if (typeof body.location === 'string') updates.location = body.location.trim();
  if (typeof body.year === 'string') updates.year = body.year.trim();
  if (typeof body.cover_image === 'string') updates.cover_image = body.cover_image.trim();
  if (typeof body.description === 'string') updates.description = body.description.trim();

  if (body.highlights !== undefined) {
    if (Array.isArray(body.highlights)) {
      updates.highlights = JSON.stringify(
        body.highlights.map((h) => String(h).trim()).filter(Boolean)
      );
    } else if (typeof body.highlights === 'string') {
      try {
        const parsed = JSON.parse(body.highlights);
        updates.highlights = Array.isArray(parsed)
          ? JSON.stringify(parsed.map((h) => String(h).trim()).filter(Boolean))
          : '[]';
      } catch {
        updates.highlights = JSON.stringify(
          body.highlights.split(',').map((h) => h.trim()).filter(Boolean)
        );
      }
    }
  }

  if (
    ('title' in updates && !updates.title) ||
    ('category' in updates && !updates.category) ||
    ('location' in updates && !updates.location) ||
    ('year' in updates && !updates.year) ||
    ('cover_image' in updates && !updates.cover_image)
  ) {
    return new Response(
      JSON.stringify({ error: 'Judul, kategori, lokasi, tahun, dan cover image tidak boleh kosong' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const gallery = Array.isArray(body.gallery)
    ? body.gallery.map((u) => String(u).trim()).filter(Boolean)
    : undefined;

  const project = await updateProject(db, params.id!, updates, gallery);
  if (!project) {
    return new Response(JSON.stringify({ error: 'Proyek tidak ditemukan' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }
  return new Response(JSON.stringify(project), { headers: JSON_HEADERS });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const deleted = await deleteProject(db, params.id!);
  if (!deleted) {
    return new Response(JSON.stringify({ error: 'Proyek tidak ditemukan' }), {
      status: 404,
      headers: JSON_HEADERS,
    });
  }
  return new Response(JSON.stringify({ success: true }), { headers: JSON_HEADERS });
};
