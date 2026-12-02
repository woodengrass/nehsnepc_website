import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchCommittedImageOriginal, fetchCommittedMdx, PREVIEW_GITHUB_TIMEOUT_MS } from '../../lib/preview/github';
import { loadPreviewManifest, resetPreviewManifestCache } from '../../lib/preview/manifest';

// Stall guard (see lib/preview/github-requests-need-deadlines.adr.md).
function waitForAbort(signal: AbortSignal, fail: (reason: unknown) => void) {
  // Bound a failed test without mistaking the fixture deadline for a request abort.
  const deadline = setTimeout(() => fail(new Error('fixture deadline elapsed')), 150);
  signal.addEventListener('abort', () => {
    clearTimeout(deadline);
    fail(signal.reason);
  }, { once: true });
}

for (const stage of ['headers', 'body'] as const) {
  test(`GitHub deadlines abort stalled ${stage} for MDX and images`, async (t) => {
    const requests: { host: string; signal: AbortSignal }[] = [];
    const primaryAbortedAtFallback: boolean[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      const host = new URL(url).hostname;
      assert.ok(init.signal);
      if (host === 'raw.githubusercontent.com') {
        primaryAbortedAtFallback.push(requests.at(-1)?.signal.aborted ?? false);
        if (stage === 'body') return new Response(new Uint8Array([1, 2, 3]));
      }
      const signal = init.signal;
      requests.push({ host, signal });
      if (stage === 'headers') return new Promise<never>((_, reject) => waitForAbort(signal, reject));
      return new Response(new ReadableStream({
        start(stream) {
          waitForAbort(signal, (reason) => stream.error(reason));
        }
      }));
    });

    await assert.rejects(fetchCommittedMdx('example', 'main', 20), {
      name: 'PreviewFetchError', kind: 'timeout', message: /逾時/
    });
    assert.deepEqual(requests.splice(0).map(({ host, signal }) => [host, signal.aborted]), [
      ['api.github.com', true]
    ]);

    const image = fetchCommittedImageOriginal('example/stalled.jpg', 'main', 20);
    if (stage === 'headers') {
      await assert.rejects(image, { name: 'PreviewFetchError', kind: 'not-found' });
      assert.deepEqual(requests.map(({ host, signal }) => [host, signal.aborted]), [
        ['api.github.com', true],
        ['raw.githubusercontent.com', true]
      ]);
    } else {
      const { objectUrl, byteSize } = await image;
      URL.revokeObjectURL(objectUrl);
      assert.equal(byteSize, 3);
    }
    assert.deepEqual(primaryAbortedAtFallback, [true], 'image request must abort before the alternate host is tried');
  });

  test(`Preview manifest falls back when ${stage} stall`, async (t) => {
    resetPreviewManifestCache();
    t.after(resetPreviewManifestCache);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let signal: AbortSignal | undefined;
    let settled = false;
    t.mock.method(globalThis, 'fetch', (_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      if (stage === 'headers') {
        return new Promise<never>((_, reject) => {
          signal?.addEventListener('abort', () => reject(signal?.reason), { once: true });
        });
      }
      return Promise.resolve(new Response(new ReadableStream({
        start(stream) {
          signal?.addEventListener('abort', () => stream.error(signal?.reason), { once: true });
        }
      })));
    });

    const manifest = loadPreviewManifest().then((value) => {
      settled = true;
      return value;
    });
    await Promise.resolve();
    assert.equal(settled, false, 'a pending manifest must still be loading before the deadline');
    t.mock.timers.tick(PREVIEW_GITHUB_TIMEOUT_MS);
    assert.equal(signal?.aborted, true, `stalled manifest ${stage} still pending after the preview deadline`);
    assert.equal(await manifest, null);
  });
}

test('A disconnected image body falls back to the alternate host', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (new URL(url).hostname === 'raw.githubusercontent.com') return new Response(new Uint8Array([1, 2, 3]));
    return new Response(new ReadableStream({
      start(stream) {
        stream.error(new Error('body disconnected'));
      }
    }));
  });
  const { objectUrl, byteSize } = await fetchCommittedImageOriginal('example/broken.jpg', 'main', 20);
  URL.revokeObjectURL(objectUrl);
  assert.equal(byteSize, 3);
});
