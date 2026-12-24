import type { APIRoute } from 'astro';
import { getReferencedMediaMap, type MediaUsageRef } from '@/lib/db';
import { deleteManyFromR2, listAllR2Objects, normalizeR2Key } from '@/lib/r2';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function inferContentType(key: string, httpContentType?: string): string {
  if (httpContentType) return httpContentType;
  const lower = key.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

function classifyMediaType(contentType: string): 'image' | 'video' | 'other' {
  if (contentType.startsWith('image/')) return 'image';
  if (contentType.startsWith('video/')) return 'video';
  return 'other';
}

export interface StorageMediaItem {
  key: string;
  url: string;
  size: number;
  uploaded: string | null;
  contentType: string;
  mediaType: 'image' | 'video' | 'other';
  inUse: boolean;
  usedBy: MediaUsageRef[];
}

export const GET: APIRoute = async ({ locals }) => {
  const db = locals.runtime?.env?.DB;
  const r2 = locals.runtime?.env?.R2;

  if (!r2) {
    return new Response(JSON.stringify({ error: 'Bucket R2 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  const [objects, usageMap] = await Promise.all([
    listAllR2Objects(r2),
    getReferencedMediaMap(db),
  ]);

  let totalSize = 0;
  let usedFiles = 0;
  let usedSize = 0;
  let unusedFiles = 0;
  let unusedSize = 0;

  const items: StorageMediaItem[] = objects
    .map((obj) => {
      const contentType = inferContentType(obj.key, obj.httpMetadata?.contentType);
      const usedBy = usageMap.get(obj.key) ?? [];
      const inUse = usedBy.length > 0;
      const size = Number(obj.size ?? 0);

      totalSize += size;
      if (inUse) {
        usedFiles++;
        usedSize += size;
      } else {
        unusedFiles++;
        unusedSize += size;
      }

      return {
        key: obj.key,
        url: `/images/r2/${obj.key}`,
        size,
        uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null,
        contentType,
        mediaType: classifyMediaType(contentType),
        inUse,
        usedBy,
      };
    })
    .sort((a, b) => {
      const timeA = a.uploaded ? Date.parse(a.uploaded) : 0;
      const timeB = b.uploaded ? Date.parse(b.uploaded) : 0;
      return timeB - timeA;
    });

  return new Response(
    JSON.stringify({
      items,
      summary: {
        totalFiles: items.length,
        totalSize,
        usedFiles,
        usedSize,
        unusedFiles,
        unusedSize,
      },
    }),
    { headers: JSON_HEADERS }
  );
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const db = locals.runtime?.env?.DB;
  const r2 = locals.runtime?.env?.R2;

  if (!r2) {
    return new Response(JSON.stringify({ error: 'Bucket R2 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }
  if (!db) {
    return new Response(JSON.stringify({ error: 'Database D1 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  let body: { keys?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Body JSON tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    return new Response(JSON.stringify({ error: 'Pilih minimal satu file untuk dihapus' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const normalizedKeys = [
    ...new Set(
      body.keys
        .filter((k): k is string => typeof k === 'string')
        .map(normalizeR2Key)
        .filter(Boolean)
    ),
  ];

  if (normalizedKeys.length === 0) {
    return new Response(JSON.stringify({ error: 'Daftar key media tidak valid' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  // Re-verify live D1 references before deleting any R2 object
  const usageMap = await getReferencedMediaMap(db);
  const blocked = normalizedKeys
    .filter((key) => (usageMap.get(key)?.length ?? 0) > 0)
    .map((key) => ({
      key,
      usedBy: usageMap.get(key) ?? [],
    }));

  if (blocked.length > 0) {
    return new Response(
      JSON.stringify({
        error: `${blocked.length} file masih digunakan di website dan tidak dapat dihapus sebelum dilepas dari Proyek atau Hero & Video.`,
        blocked,
      }),
      { status: 409, headers: JSON_HEADERS }
    );
  }

  // Compute freed bytes from current R2 listing (best-effort)
  const existingObjects = await listAllR2Objects(r2);
  const sizeByKey = new Map(existingObjects.map((o) => [o.key, Number(o.size ?? 0)]));
  const freedBytes = normalizedKeys.reduce((sum, key) => sum + (sizeByKey.get(key) ?? 0), 0);

  const deletedCount = await deleteManyFromR2(r2, normalizedKeys);

  return new Response(
    JSON.stringify({
      success: true,
      deletedCount,
      freedBytes,
    }),
    { headers: JSON_HEADERS }
  );
};
