import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchCommittedImageOriginal, fetchCommittedMdx } from '../../lib/preview/github';

function stalledResponse(signal: AbortSignal) {
  return new Response(new ReadableStream({
    start(stream) {
      // Bound the test run even when the caller fails to abort the body.
      const deadline = setTimeout(() => stream.error(new Error('fixture body deadline elapsed')), 150);
      signal.addEventListener('abort', () => {
        clearTimeout(deadline);
        stream.error(signal.reason);
      }, { once: true });
    }
  }));
}

test('GitHub deadline includes the body and image body failures use the alternate host', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const host = new URL(url).hostname;
    if (host === 'raw.githubusercontent.com') return new Response(new Uint8Array([1, 2, 3]));
    if (url.includes('broken.jpg')) {
      return new Response(new ReadableStream({
        start(stream) {
          stream.error(new Error('body disconnected'));
        }
      }));
    }
    assert.ok(init.signal);
    return stalledResponse(init.signal);
  });

  const outcomes = await Promise.allSettled([
    fetchCommittedMdx('example', 'main', 20),
    fetchCommittedImageOriginal('example/stalled.jpg', 'main', 20),
    fetchCommittedImageOriginal('example/broken.jpg', 'main', 20)
  ]);
  const results = outcomes.map((outcome) => {
    if (outcome.status === 'rejected') return outcome.reason.kind ?? outcome.reason.message;
    if ('raw' in outcome.value) return outcome.value.raw;
    URL.revokeObjectURL(outcome.value.objectUrl);
    return outcome.value.byteSize;
  });
  assert.deepEqual(results, ['timeout', 3, 3]);
});
