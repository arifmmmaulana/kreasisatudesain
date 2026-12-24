export async function uploadToR2(r2: R2Bucket, key: string, file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  await r2.put(key, buffer, {
    httpMetadata: { contentType: file.type },
  });
  return `/images/r2/${key}`;
}

export async function deleteFromR2(r2: R2Bucket, keyOrUrl: string) {
  const objectKey = keyOrUrl.replace(/^\/?images\/r2\//, '');
  if (!objectKey) return;
  await r2.delete(objectKey);
}
