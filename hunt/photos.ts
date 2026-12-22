import { Problem } from './auth';

const invalid = () => new Problem(415, '照片無法讀取，請改用較小的 JPEG，或將照片截圖後再試。');

// Images can preserve copyright EXIF. Keep only a still WebP's encoded pixels;
// discard extended headers, EXIF, XMP, C2PA and any trailing data before R2.
function pixels(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250) throw invalid();
  for (let at = 12; at + 8 <= buffer.byteLength;) {
    const chunk = view.getUint32(at);
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size + (size % 2);
    if (end > buffer.byteLength) throw invalid();
    if (chunk === 0x56503820 || chunk === 0x5650384c) { // VP8 or VP8L
      const bytes = new Uint8Array(buffer);
      bytes.copyWithin(12, at, end);
      view.setUint32(4, end - at + 4, true);
      return bytes.subarray(0, end - at + 12);
    }
    at = end;
  }
  throw invalid();
}

export async function photo(req: Request, env: Env) {
  const length = Number(req.headers.get('content-length'));
  if (!req.body || req.headers.get('content-type') !== 'image/jpeg' || !length || length > 4 * 1024 * 1024) {
    throw invalid();
  }
  try {
    const output = await env.IMAGES.input(req.body)
      .transform({ width: 960, height: 960, fit: 'scale-down' })
      .output({ format: 'image/webp', anim: false, quality: 82 });
    return pixels(await output.response().arrayBuffer());
  } catch {
    throw invalid();
  }
}

export async function serve(env: Env, key: string | null) {
  const item = key && await env.PHOTOS.get(key);
  if (!item) throw new Problem(404, '找不到照片。');
  return new Response(item.body, { headers: { 'Content-Type': 'image/webp' } });
}

export async function purge(env: Env, prefix: string) {
  for (;;) {
    const page = await env.PHOTOS.list({ prefix });
    if (page.objects.length) await env.PHOTOS.delete(page.objects.map(item => item.key));
    if (!page.truncated) return;
  }
}
