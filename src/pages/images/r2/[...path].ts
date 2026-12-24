import type { APIRoute } from 'astro';

export const prerender = false;

function inferContentType(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/webp';
}

function parseSingleByteRange(rangeHeader: string, totalSize: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  if (!startStr && endStr) {
    // Suffix range: bytes=-N
    const suffix = Number(endStr);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const start = Math.max(totalSize - suffix, 0);
    return { start, end: totalSize - 1 };
  }

  const start = Number(startStr);
  const end = endStr ? Math.min(Number(endStr), totalSize - 1) : totalSize - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || start > end) {
    return null;
  }
  return { start, end };
}

export const HEAD: APIRoute = async ({ params, locals }) => {
  const key = params.path;
  if (!key) return new Response(null, { status: 404 });

  const r2 = locals.runtime?.env?.R2;
  if (!r2) return new Response(null, { status: 500 });

  const meta = r2.head ? await r2.head(key) : await r2.get(key);
  if (!meta) return new Response(null, { status: 404 });

  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': meta.httpMetadata?.contentType || inferContentType(key),
      'Content-Length': String(meta.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};

export const GET: APIRoute = async ({ params, request, locals }) => {
  const key = params.path;
  if (!key) return new Response('Not found', { status: 404 });

  const r2 = locals.runtime?.env?.R2;
  if (!r2) return new Response('R2 binding not found', { status: 500 });

  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    const head = r2.head ? await r2.head(key) : null;
    if (r2.head && !head) {
      return new Response('Not found', { status: 404 });
    }

    const parsed = head ? parseSingleByteRange(rangeHeader, head.size) : null;
    if (head && !parsed) {
      return new Response('Requested Range Not Satisfiable', {
        status: 416,
        headers: {
          'Content-Range': `bytes */${head.size}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }

    const r2Range = parsed
      ? { offset: parsed.start, length: parsed.end - parsed.start + 1 }
      : request.headers;

    const object = await r2.get(key, { range: r2Range });
    if (!object) return new Response('Not found', { status: 404 });

    const totalSize = object.size;
    const range = parsed ?? parseSingleByteRange(rangeHeader, totalSize);
    if (!range) {
      return new Response('Requested Range Not Satisfiable', {
        status: 416,
        headers: {
          'Content-Range': `bytes */${totalSize}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }

    const contentLength = range.end - range.start + 1;
    return new Response(object.body, {
      status: 206,
      headers: {
        'Content-Type': object.httpMetadata?.contentType || inferContentType(key),
        'Content-Range': `bytes ${range.start}-${range.end}/${totalSize}`,
        'Content-Length': String(contentLength),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  const object = await r2.get(key);
  if (!object) return new Response('Not found', { status: 404 });

  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType || inferContentType(key),
      'Content-Length': String(object.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
