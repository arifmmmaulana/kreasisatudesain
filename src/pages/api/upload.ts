import type { APIRoute } from 'astro';
import { uploadToR2 } from '@/lib/r2';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB

const ALLOWED_IMAGE_TYPES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/avif',
  'image/gif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);

function inferTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.gif')) return 'image/gif';
  return '';
}

export const POST: APIRoute = async ({ request, locals }) => {
  const r2 = locals.runtime?.env?.R2;
  if (!r2) {
    return new Response(JSON.stringify({ error: 'Bucket R2 belum terkonfigurasi' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(JSON.stringify({ error: 'Format upload harus multipart/form-data' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return new Response(JSON.stringify({ error: 'File tidak ditemukan' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const requestedKind = formData.get('kind');
  const kind = requestedKind === 'video' || requestedKind === 'image' ? requestedKind : 'any';
  const mimeType = file.type || inferTypeFromFilename(file.name);

  const isVideo = ALLOWED_VIDEO_TYPES.has(mimeType);
  const isImage = ALLOWED_IMAGE_TYPES.has(mimeType);

  if (kind === 'video' && !isVideo) {
    return new Response(
      JSON.stringify({ error: 'Format video tidak didukung. Gunakan MP4 atau WebM.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  if (kind === 'image' && !isImage) {
    return new Response(
      JSON.stringify({ error: 'Format gambar tidak didukung. Gunakan WebP, JPG, PNG, AVIF, atau GIF.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  if (!isVideo && !isImage) {
    return new Response(
      JSON.stringify({
        error: 'Format file tidak didukung. Gunakan gambar (WebP/JPG/PNG/AVIF/GIF) atau video (MP4/WebM).',
      }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
  if (file.size > maxSize) {
    return new Response(
      JSON.stringify({
        error: isVideo ? 'Ukuran video maksimal 50 MB' : 'Ukuran gambar maksimal 10 MB',
      }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const safeName = file.name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const fallbackName = isVideo ? 'video.mp4' : 'image.webp';
  const prefix = isVideo ? 'videos/' : '';
  const key = `${prefix}${Date.now()}-${safeName || fallbackName}`;
  const url = await uploadToR2(r2, key, file);

  return new Response(
    JSON.stringify({
      url,
      key,
      contentType: mimeType,
      size: file.size,
    }),
    {
      status: 201,
      headers: JSON_HEADERS,
    }
  );
};
