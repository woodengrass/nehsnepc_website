import { Problem } from './auth';

const invalid = () => new Problem(415, '照片無法讀取，請改用較小的 JPEG，或將照片截圖後再試。');
const publishWindow = 60_000;
const sweepGrace = 5 * 60_000;
const dbTime = "unixepoch('subsec') * 1000";
export const photoCanPublish = `${dbTime} < ?`;

export async function stagePhoto(env: Env, prefix: string, bytes: Uint8Array) {
  const publishBy = Date.now() + publishWindow;
  const key = `${prefix}${crypto.randomUUID()}.${publishBy}`;
  await env.PHOTOS.put(key, bytes);
  return { key, publishBy };
}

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

export function photoBody(req: Request) {
  const length = Number(req.headers.get('content-length'));
  if (!req.body || req.headers.get('content-type') !== 'image/jpeg' || !length || length > 4 * 1024 * 1024) {
    throw invalid();
  }
  return req.body;
}

export async function transcode(body: ReadableStream<Uint8Array>, env: Env) {
  try {
    const output = await env.IMAGES.input(body)
      .transform({ width: 960, height: 960, fit: 'scale-down' })
      .output({ format: 'image/webp', anim: false, quality: 82 });
    return pixels(await output.response().arrayBuffer());
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && Number(error.code) === 9422) {
      throw new Problem(503, '本月照片處理額度已用完，請通知幹部。這張照片尚未送出。');
    }
    throw invalid();
  }
}

export function photo(req: Request, env: Env) {
  return transcode(photoBody(req), env);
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

export async function sweepUnreferencedPhotos(env: Env, now: number) {
  for (const [prefix, references] of [['targets/', 'targets'], ['members/', 'attempts']]) {
    let cursor: string | undefined;
    do {
      const page: R2Objects = await env.PHOTOS.list({ prefix, cursor });
      const candidates = page.objects.filter(item => item.uploaded.getTime() <= now - sweepGrace);
      if (candidates.length) {
        const deadlines = Object.fromEntries(candidates.map(item => [item.key, Number(item.key.match(/\.(\d+)$/)?.[1] ?? 0)]));
        // Compare the same deadline on the D1 primary for both publication and
        // cleanup. A delayed INSERT cannot create a reference after this read.
        const { results } = await env.DB.prepare(`SELECT key AS photo FROM json_each(?)
          WHERE value <= ${dbTime}
            AND NOT EXISTS (SELECT 1 FROM ${references} WHERE photo=key)`)
          .bind(JSON.stringify(deadlines)).all<{ photo: string }>();
        if (results.length) await env.PHOTOS.delete(results.map(item => item.photo));
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  }
}
