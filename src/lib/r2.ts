export function normalizeR2Key(keyOrUrl: string): string {
  const trimmed = keyOrUrl.trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(/^\/?images\/r2\//, '');
  try {
    return decodeURIComponent(stripped);
  } catch {
    return stripped;
  }
}

export function isR2MediaUrl(url: string): boolean {
  return /^\/?images\/r2\/.+/.test(url.trim());
}

export async function uploadToR2(r2: R2Bucket, key: string, file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  await r2.put(key, buffer, {
    httpMetadata: { contentType: file.type },
  });
  return `/images/r2/${key}`;
}

export async function deleteFromR2(r2: R2Bucket, keyOrUrl: string) {
  const objectKey = normalizeR2Key(keyOrUrl);
  if (!objectKey) return;
  await r2.delete(objectKey);
}

export async function deleteManyFromR2(r2: R2Bucket, keys: string[]): Promise<number> {
  const uniqueKeys = [...new Set(keys.map(normalizeR2Key).filter(Boolean))];
  if (uniqueKeys.length === 0) return 0;

  const CHUNK_SIZE = 1000;
  for (let i = 0; i < uniqueKeys.length; i += CHUNK_SIZE) {
    const chunk = uniqueKeys.slice(i, i + CHUNK_SIZE);
    await r2.delete(chunk);
  }
  return uniqueKeys.length;
}

export async function listAllR2Objects(r2: R2Bucket): Promise<R2Object[]> {
  const all: R2Object[] = [];
  let cursor: string | undefined;

  while (true) {
    const result = await r2.list({
      cursor,
      limit: 1000,
      include: ['httpMetadata'],
    });
    all.push(...(result.objects ?? []));
    if (!result.truncated || !result.cursor) break;
    cursor = result.cursor;
  }

  return all;
}
