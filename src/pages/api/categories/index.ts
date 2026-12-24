import type { APIRoute } from 'astro';
import { createCategory, getCategories } from '@/lib/db';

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

  const categories = await getCategories(db);
  return new Response(JSON.stringify(categories), { headers: JSON_HEADERS });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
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
  const result = await createCategory(db, name);
  if (result.error) {
    return new Response(JSON.stringify({ error: result.error }), {
      status: result.status ?? 400,
      headers: JSON_HEADERS,
    });
  }

  return new Response(JSON.stringify(result.category), {
    status: 201,
    headers: JSON_HEADERS,
  });
};
