import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { getAllArticles, getArticle } from '../../lib/content';
import { articleImageSet } from '../../lib/article-images';
import { parsePreviewMdx, previewReadingMinutes } from '../../lib/preview/frontmatter';
import { previewImageSet, previewSourceRel } from '../../lib/preview/manifest';
import {
  PREVIEW_ORIGINAL_BUDGET_BYTES,
  PreviewFetchError,
  fetchCommittedImageOriginal,
  isSafeOriginalRel
} from '../../lib/preview/github';
import { readingMinutes } from '../../lib/content';

const ROOT = process.cwd();

test.describe('preview parse parity: server vs client', () => {
  test('warns about a misspelled draft flag and a forbidden per-article license', () => {
    const raw = '---\ntitle: Fixture\ndescription: Fixture\ndate: 2026-02-28\ncategory: basic\ndrafts: true\nlicense: CC0\n---\n';
    const { warnings } = parsePreviewMdx(raw, 'fixture');
    expect(warnings.join('\n')).toContain('drafts');
    expect(warnings.join('\n')).toContain('CC BY-SA 4.0');
  });

  const articles = getAllArticles(true);
  test('the repository has articles to compare across parsers', () => {
    expect(articles.length).toBeGreaterThan(0);
  });

  for (const meta of articles) {
    test(`slug ${meta.slug}: frontmatter + body + reading time match`, () => {
      const server = getArticle(meta.slug);
      expect(server).not.toBeNull();
      if (!server) return;
      const raw = fs.readFileSync(path.join(ROOT, 'content', 'articles', `${meta.slug}.mdx`), 'utf8');
      const client = parsePreviewMdx(raw, meta.slug);
      expect(client.warnings, `${meta.slug} preview warnings`).toEqual([]);
      expect(client.data.title).toBe(server.title);
      expect(client.data.description).toBe(server.description);
      expect(client.data.date).toBe(server.date);
      expect(client.data.updated).toBe(server.updated);
      expect(client.data.category).toBe(server.category);
      expect(client.data.tags).toEqual(server.tags);
      expect(client.data.cover).toBe(server.cover);
      expect(client.data.coverAlt).toBe(server.coverAlt);
      expect(client.data.draft).toBe(server.draft);
      expect(client.data.author).toBe(server.author);
      expect(client.body).toBe(server.content);
      expect(previewReadingMinutes(client.body)).toBe(readingMinutes(server.content));
    });
  }
});

test.describe('preview manifest math parity', () => {
  test('preview and production resolve the same sorted responsive sources and fallback', () => {
    const root = fs.mkdtempSync(path.join(tmpdir(), 'article-manifest-parity-'));
    const src = '/images/generated/articles/example/cover.jpg';
    const manifest = { items: { 'example/cover.jpg': { widths: [1280, 640], width: 1280, height: 720 } } };
    const expected = {
      rel: 'example/cover.jpg',
      width: 1280,
      height: 720,
      widths: [640, 1280],
      avifSrcSet: '/images/generated/articles/example/cover-640.avif 640w, /images/generated/articles/example/cover-1280.avif 1280w',
      webpSrcSet: '/images/generated/articles/example/cover-640.webp 640w, /images/generated/articles/example/cover-1280.webp 1280w',
      fallbackSrc: src
    };
    try {
      process.chdir(root);
      expect(articleImageSet(src)).toBeNull();
      expect(previewImageSet(src, null)).toBeNull();
      fs.mkdirSync('public/images/generated', { recursive: true });
      fs.writeFileSync('public/images/generated/articles.manifest.json', JSON.stringify(manifest));
      expect(articleImageSet(src)).toEqual(expected);
      expect(previewImageSet(src, manifest)).toEqual({ set: expected });
    } finally {
      process.chdir(ROOT);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test('non-managed and traversal paths fall back on both sides', () => {
    expect(articleImageSet('/images/generated/hero-1280.webp')).toBeNull();
    expect(previewImageSet('/images/generated/hero-1280.webp', { items: {} })).toBeNull();
    expect(articleImageSet('/images/generated/articles/../x.jpg')).toBeNull();
    expect(previewImageSet('/images/generated/articles/../x.jpg', { items: {} })).toBeNull();
  });
});

test.describe('preview original fallback (three states)', () => {
  test('previewSourceRel mirrors generated prefix to the versioned source rel', () => {
    expect(previewSourceRel('/images/generated/articles/example/cover.jpg')).toBe('example/cover.jpg');
    expect(previewSourceRel('/images/generated/articles/a/b/c.png')).toBe('a/b/c.png');
    expect(previewSourceRel('/images/generated/hero-1280.webp')).toBeNull();
    expect(previewSourceRel('/images/generated/articles/../x.jpg')).toBeNull();
    expect(previewSourceRel('/images/generated/articles/')).toBeNull();
  });

  test('isSafeOriginalRel accepts nested rels, rejects escapes', () => {
    expect(isSafeOriginalRel('example/cover.jpg')).toBe(true);
    expect(isSafeOriginalRel('a/b/c.png')).toBe(true);
    expect(isSafeOriginalRel('')).toBe(false);
    expect(isSafeOriginalRel('/example/cover.jpg')).toBe(false);
    expect(isSafeOriginalRel('../x.jpg')).toBe(false);
    expect(isSafeOriginalRel('a/../b.jpg')).toBe(false);
    expect(isSafeOriginalRel('a\\b.jpg')).toBe(false);
    expect(isSafeOriginalRel('a b.jpg')).toBe(false);
  });

  test('a loaded manifest without the managed image reports missing derivatives', () => {
    expect(previewImageSet('/images/generated/articles/example/cover.jpg', { items: {} }))
      .toEqual({ missing: true });
  });

  // In-memory stubbed fetch battery: no network, no fixture files, and the
  // committed manifest is never mutated — rows are pruned in stub objects.
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );

  async function withStubbedFetch(
    handler: (url: string) => Response,
    run: (calls: string[]) => Promise<void>
  ): Promise<void> {
    const realFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push(url);
      return handler(url);
    }) as typeof fetch;
    try {
      await run(calls);
    } finally {
      globalThis.fetch = realFetch;
    }
  }

  test('contents API primary returns an object URL (no srcset by definition)', async () => {
    await withStubbedFetch(
      () => new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } }),
      async (calls) => {
        const result = await fetchCommittedImageOriginal('example/new.jpg', 'preview/alice');
        expect(result.byteSize).toBe(PNG.length);
        expect(result.objectUrl.startsWith('blob:')).toBe(true);
        expect(calls).toHaveLength(1);
        expect(calls[0]).toContain('api.github.com');
        expect(calls[0]).toContain('assets/articles/example/new.jpg');
        expect(calls[0]).toContain('ref=preview%2Falice');
        URL.revokeObjectURL(result.objectUrl);
      }
    );
  });

  test('contents 404 falls back to raw.githubusercontent on the same branch', async () => {
    await withStubbedFetch(
      (url) =>
        url.includes('api.github.com')
          ? new Response('Not Found', { status: 404 })
          : new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } }),
      async (calls) => {
        const result = await fetchCommittedImageOriginal('example/new.jpg', 'main');
        expect(result.byteSize).toBe(PNG.length);
        expect(calls).toHaveLength(2);
        expect(calls[1]).toContain('raw.githubusercontent.com');
        expect(calls[1]).toContain('/main/assets/articles/example/new.jpg');
        URL.revokeObjectURL(result.objectUrl);
      }
    );
  });

  test('original also missing → not-found (caller keeps the honest placeholder)', async () => {
    await withStubbedFetch(
      () => new Response('Not Found', { status: 404 }),
      async (calls) => {
        await expect(fetchCommittedImageOriginal('example/new.jpg', 'main')).rejects.toMatchObject({
          name: 'PreviewFetchError',
          kind: 'not-found'
        });
        expect(calls).toHaveLength(2);
      }
    );
  });

  test('oversize original is refused without rendering', async () => {
    await withStubbedFetch(
      () =>
        new Response(PNG, {
          status: 200,
          headers: { 'content-length': String(PREVIEW_ORIGINAL_BUDGET_BYTES + 1) }
        }),
      async () => {
        await expect(fetchCommittedImageOriginal('example/new.jpg', 'main')).rejects.toMatchObject({
          name: 'PreviewFetchError'
        });
      }
    );
  });

  test('rate-limit body surfaces as rate-limited, not silent', async () => {
    await withStubbedFetch(
      () => new Response(JSON.stringify({ message: 'API rate limit exceeded' }), { status: 403 }),
      async () => {
        await expect(fetchCommittedImageOriginal('example/new.jpg', 'main')).rejects.toMatchObject({
          kind: 'rate-limited'
        });
      }
    );
  });

  test('unsafe rel/branch never reach the network', async () => {
    await withStubbedFetch(
      () => new Response(PNG, { status: 200 }),
      async (calls) => {
        await expect(fetchCommittedImageOriginal('../x.jpg', 'main')).rejects.toBeInstanceOf(
          PreviewFetchError
        );
        await expect(fetchCommittedImageOriginal('example/new.jpg', 'a..b')).rejects.toMatchObject({
          kind: 'invalid-branch'
        });
        expect(calls).toHaveLength(0);
      }
    );
  });

  // Stall guard (see lib/preview/github-requests-need-deadlines.adr.md) lives in github.test.ts.
});
