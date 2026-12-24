import type { APIRoute } from 'astro';
import { getProjects, getProject, createProject } from '@/lib/db';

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

  const projects = await getProjects(db);
  return new Response(JSON.stringify(projects), { headers: JSON_HEADERS });
};

export const POST: APIRoute = async ({ request, locals }) => {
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

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const year = typeof body.year === 'string' ? body.year.trim() : '';
  const coverImage = typeof body.cover_image === 'string' ? body.cover_image.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';

  if (!title || !category || !location || !year || !coverImage) {
    return new Response(
      JSON.stringify({ error: 'Judul, kategori, lokasi, tahun, dan cover image wajib diisi' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  let highlightsJson = '[]';
  if (Array.isArray(body.highlights)) {
    highlightsJson = JSON.stringify(
      body.highlights.map((h) => String(h).trim()).filter(Boolean)
    );
  } else if (typeof body.highlights === 'string' && body.highlights.trim()) {
    try {
      const parsed = JSON.parse(body.highlights);
      highlightsJson = Array.isArray(parsed)
        ? JSON.stringify(parsed.map((h) => String(h).trim()).filter(Boolean))
        : '[]';
    } catch {
      highlightsJson = JSON.stringify(
        body.highlights.split(',').map((h) => h.trim()).filter(Boolean)
      );
    }
  }

  const rawId =
    typeof body.id === 'string' && body.id.trim()
      ? body.id.trim()
      : title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
  let id = rawId || `project-${Date.now()}`;

  // Avoid UNIQUE constraint collision if a project with the same slug exists
  const existing = await getProject(db, id);
  if (existing) {
    id = `${id}-${Date.now().toString(36).slice(-4)}`;
  }

  const gallery = Array.isArray(body.gallery)
    ? body.gallery.map((u) => String(u).trim()).filter(Boolean)
    : undefined;

  const project = await createProject(
    db,
    {
      id,
      title,
      category,
      location,
      year,
      cover_image: coverImage,
      description,
      highlights: highlightsJson,
    },
    gallery
  );

  return new Response(JSON.stringify(project), {
    status: 201,
    headers: JSON_HEADERS,
  });
};
