import type { APIRoute } from 'astro';
import { seedProjects } from '@/lib/db';
import { projectsData } from '@/data/projects';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const POST: APIRoute = async ({ locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const inserted = await seedProjects(db, projectsData);
  return new Response(
    JSON.stringify({
      success: true,
      inserted,
      totalBuiltIn: projectsData.length,
    }),
    { status: 200, headers: JSON_HEADERS }
  );
};
