import type { Hunt, HuntUpdate, TargetConfirmation } from './contract';

export const api = process.env.NODE_ENV === 'development'
  ? process.env.NEXT_PUBLIC_HUNT_API || 'http://127.0.0.1:8787'
  : 'https://hunt-api.nehsnepc.com';

export async function request(path: string, data?: object): Promise<void> {
  const image = data instanceof Blob;
  await send(path, {
    method: 'POST',
    headers: { 'Content-Type': image ? 'image/jpeg' : 'application/json' },
    body: image ? data : JSON.stringify(data ?? {}),
  });
}

export function progress(previous?: Hunt): Promise<Hunt | HuntUpdate | undefined> {
  const query = previous?.revision === undefined ? '' : '?' + new URLSearchParams({
    since: String(previous.revision), view: previous.self?.id ?? previous.role, phase: previous.phase,
  });
  return send('/state' + query, { method: 'GET' });
}

export class HuntRequestError extends Error {
  constructor(message: string, readonly status: number, readonly confirmation?: TargetConfirmation) {
    super(message);
  }
}

async function send(path: string, init: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(api + path, { ...init, credentials: 'include', signal: controller.signal });
    if (response.status === 204) return;
    const result = await response.json();
    if (!response.ok) {
      const confirmation = response.status === 409 && Number.isSafeInteger(result.count) && Number.isSafeInteger(result.last)
        ? { count: result.count, last: result.last } : undefined;
      throw new HuntRequestError(result.error || '操作未完成，請再試一次。', response.status, confirmation);
    }
    return result;
  } catch (error) {
    if (controller.signal.aborted || error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error('連線中斷，請確認網路並更新進度後再試。');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function preparePhoto(file: File): Promise<Blob> {
  if (file.size > 24 * 1024 * 1024) throw new Error('照片太大，請縮小到 24 MB 以內或改傳截圖。');
  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error();
    return blob;
  } catch {
    throw new Error('無法讀取這張照片。HEIC 請先轉成 JPEG，或將照片截圖後再選取。');
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
