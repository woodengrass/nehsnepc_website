export type PreviewFetchErrorKind =
  | 'invalid-slug'
  | 'invalid-branch'
  | 'not-found'
  | 'rate-limited'
  | 'forbidden'
  | 'timeout'
  | 'network';

export class PreviewFetchError extends Error {
  readonly kind: PreviewFetchErrorKind;

  constructor(kind: PreviewFetchErrorKind, message: string) {
    super(message);
    this.name = 'PreviewFetchError';
    this.kind = kind;
  }
}

export const PREVIEW_REQUEST_TIMEOUT_MS = 30_000;

export async function fetchWithTimeout<T>(
  url: string,
  init: Omit<RequestInit, 'signal'>,
  readBody: (response: Response) => Promise<T>,
  timeoutMs: number = PREVIEW_REQUEST_TIMEOUT_MS
): Promise<{ status: number; body: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return { status: response.status, body: await readBody(response) };
  } catch {
    if (controller.signal.aborted) {
      throw new PreviewFetchError(
        'timeout',
        '讀取逾時（30 秒內無回應），可能是連線停滯，請檢查連線後再試一次。'
      );
    }
    throw new PreviewFetchError('network', '網路連線失敗，請檢查連線後再試一次。');
  } finally {
    clearTimeout(timer);
  }
}
