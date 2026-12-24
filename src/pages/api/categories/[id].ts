import type { APIRoute } from 'astro';
import { deleteCategory, renameCategory } from '@/lib/db';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function parseCategoryId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const id = parseCategoryId(params.id);
  if (!id) {
    return new Response(JSON.stringify({ error: 'ID kategori tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Body JSON tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const name = typeof body.name === 'string' ? body.name : '';
  const result = await renameCategory(db, id, name);
  if (result.error) {
    return new Response(JSON.stringify({ error: result.error }), {
      status: result.status ?? 400,
      headers: JSON_HEADERS,
    });
  }

  return new Response(
    JSON.stringify({
      category: result.category,
      oldName: result.oldName,
      updatedProjects: result.updatedProjects ?? 0,
    }),
    { headers: JSON_HEADERS }
  );
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const id = parseCategoryId(params.id);
  if (!id) {
    return new Response(JSON.stringify({ error: 'ID kategori tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const result = await deleteCategory(db, id);
  if (result.error) {
    return new Response(JSON.stringify({ error: result.error }), {
      status: result.status ?? 400,
      headers: JSON_HEADERS,
    });
  }

  return new Response(
    JSON.stringify({
      success: true,
      deletedName: result.deletedName,
    }),
    { headers: JSON_HEADERS }
  );
};
