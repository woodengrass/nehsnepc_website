import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

import { parseArticleFrontmatter } from '../../lib/article-frontmatter';
import { ARTICLE_IMAGE_MAX_BYTES, figureTransformFilename } from '../../lib/keystatic/image-naming';
import {
  buildMissingSecretsResponse,
  getGithubSecretsStatus,
  getStorageKind,
  isLocalMode
} from '../../lib/keystatic/storage';

const ROOT = process.cwd();
const ARTICLES_DIR = path.join(ROOT, 'content', 'articles');
// Keystatic writes versioned originals here; generated derivatives live under
// public/images/generated/articles/.
const ASSETS_DIR = path.join(ROOT, 'assets', 'articles');
const GENERATED_DIR = path.join(ROOT, 'public', 'images', 'generated', 'articles');
const MANIFEST_FILE = path.join(ROOT, 'public', 'images', 'generated', 'articles.manifest.json');
const HERO_SRC = path.join(ROOT, 'assets', 'sources', 'hero-1.jpg');
const CONTACT_SRC = path.join(ROOT, 'assets', 'sources', 'contact-bg.jpg');
const EVIDENCE_DIR = path.join(ROOT, '.agent', 'evidence', 'admin-workflow');

const runId = randomUUID();
const FIXTURES = [
  { slug: `compat-gate-example-${runId}`, title: 'Compat Gate Title Example' },
  { slug: `compat-gate-exposure-${runId}`, title: 'Compat Gate Title Exposure' }
] as const;

const FIXTURE_MDX = `---
title: Compat Gate Upload Fixture
description: Test the managed cover and Figure upload controls.
date: '2026-09-30'
category: basic
draft: true
---

<Figure alt="Fixture image description" width={800} height={600} />

<Callout type="note" title="Fixture callout">
  Fixture text.
</Callout>

<Model3D src="/models/opt/probe.glb" alt="Fixture model description" poster="/images/generated/hero-1280.webp" />
`;
const CALLOUT_PROBE = 'Compat Callout Probe';

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

function sha256(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

const MANAGED_PREFIX = '/images/generated/articles/';

/** Serialized managed path -> versioned source on disk (1:1 mirror). */
function serializedToSourceAbs(serialized: string): string {
  const rel = serialized.slice(MANAGED_PREFIX.length);
  return path.join(ASSETS_DIR, ...rel.split('/'));
}

function extractCover(mdx: string): string | null {
  const cover = parseArticleFrontmatter(mdx).data.cover;
  return typeof cover === 'string' ? cover : null;
}

function extractFigureSrcs(mdx: string): string[] {
  const srcs: string[] = [];
  const re = /<Figure[^>]*\bsrc=(?:"([^"]+)"|'([^']+)'|\{["']([^"']+)["']\})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(mdx)) !== null) srcs.push(m[1] ?? m[2] ?? m[3]);
  return srcs;
}

function extractPoster(mdx: string): string | null {
  const m = mdx.match(/<Model3D[^>]*\bposter=(?:"([^"]+)"|'([^']+)')/);
  return m ? (m[1] ?? m[2]) : null;
}

const ownedFixtures = new Set<string>();
const notes: string[] = [];

test.describe('keystatic compat gate (local loopback)', () => {
  test.beforeAll(async () => {
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    for (const fx of FIXTURES) {
      const dst = path.join(ARTICLES_DIR, `${fx.slug}.mdx`);
      expect(existsSync(path.join(ASSETS_DIR, fx.slug))).toBe(false);
      expect(existsSync(path.join(GENERATED_DIR, fx.slug))).toBe(false);
      writeFileSync(dst, FIXTURE_MDX, { flag: 'wx' });
      ownedFixtures.add(fx.slug);
    }
    // 8 MiB budget: 5,557,991-byte hero must be valid.
    const heroBytes = statSync(HERO_SRC).size;
    const contactBytes = statSync(CONTACT_SRC).size;
    notes.push(`hero-1.jpg bytes=${heroBytes} contact-bg.jpg bytes=${contactBytes} budget=${ARTICLE_IMAGE_MAX_BYTES}`);
    expect(ARTICLE_IMAGE_MAX_BYTES).toBe(8 * 1024 * 1024);
    expect(heroBytes).toBe(5_557_991);
    expect(heroBytes).toBeLessThanOrEqual(ARTICLE_IMAGE_MAX_BYTES);
    expect(contactBytes).toBeLessThanOrEqual(ARTICLE_IMAGE_MAX_BYTES);

    // Two-same-basename collision proof on the final transform (unit-level).
    const a = figureTransformFilename('contact-bg.jpg');
    const b = figureTransformFilename('contact-bg.jpg');
    notes.push(`transformFilename a=${a} b=${b}`);
    expect(a).not.toBe(b);
    expect(a).toMatch(new RegExp(`^${UUID_RE}-contact-bg\\.jpg$`));
    expect(b).toMatch(new RegExp(`^${UUID_RE}-contact-bg\\.jpg$`));
  });

  test.afterAll(async () => {
    for (const slug of ownedFixtures) {
      rmSync(path.join(ARTICLES_DIR, `${slug}.mdx`), { force: true });
      rmSync(path.join(ASSETS_DIR, slug), { recursive: true, force: true });
      rmSync(path.join(GENERATED_DIR, slug), { recursive: true, force: true });
    }
    if (existsSync(MANIFEST_FILE)) {
      try {
        const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as { items?: Record<string, unknown> };
        let dropped = 0;
        for (const key of Object.keys(manifest.items ?? {})) {
          if (ownedFixtures.has(key.split('/')[0])) {
            delete manifest.items![key];
            dropped += 1;
          }
        }
        if (dropped > 0) {
          writeFileSync(MANIFEST_FILE, `${JSON.stringify(manifest, null, 2)}\n`);
          notes.push(`dropped ${dropped} disposable manifest rows`);
        }
      } catch (error) {
        notes.push(`manifest cleanup skipped: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    writeFileSync(
      path.join(EVIDENCE_DIR, 'compat-notes.log'),
      `${notes.join('\n')}\n`
    );
  });

  test('storage switch + secrets-missing 503 (no local fallback)', async ({ request }) => {
    expect(isLocalMode({ NODE_ENV: 'development', NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE: '1' } as NodeJS.ProcessEnv)).toBe(true);
    expect(isLocalMode({ NODE_ENV: 'development', NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE: '0' } as NodeJS.ProcessEnv)).toBe(false);
    expect(isLocalMode({ NODE_ENV: 'production', NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE: '1' } as NodeJS.ProcessEnv)).toBe(false);
    expect(getStorageKind({ NODE_ENV: 'development', NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE: '1' } as NodeJS.ProcessEnv)).toBe('local');
    expect(getStorageKind({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toBe('github');

    const missing = getGithubSecretsStatus({} as NodeJS.ProcessEnv);
    expect(missing.ok).toBe(false);
    expect(missing.missing).toEqual(
      expect.arrayContaining(['KEYSTATIC_GITHUB_CLIENT_ID', 'KEYSTATIC_GITHUB_CLIENT_SECRET', 'KEYSTATIC_SECRET'])
    );
    const res = buildMissingSecretsResponse(missing);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.missing).toEqual(expect.arrayContaining(['KEYSTATIC_GITHUB_CLIENT_ID']));
    // Redaction: fake secret values must never appear in the 503 body.
    const leaked = JSON.stringify(body);
    expect(leaked).not.toContain('ghp-fake-secret-value-123');
    expect(leaked).not.toContain('super-secret-session-value-1234567890');

    // Live loopback server runs in local mode: API must NOT answer 503.
    const live = await request.get('/api/keystatic/__compat-probe');
    notes.push(`live GET /api/keystatic/__compat-probe status=${live.status()}`);
    expect(live.status()).not.toBe(503);
  });

  test('admin loads with article collection', async ({ page }) => {
    await page.goto('/keystatic', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Articles', { exact: false }).first()).toBeVisible({ timeout: 90_000 });
  });

  test('Uploads keep distinct names and survive later saves', async ({ page }) => {
    const figureNames: string[] = [];
    for (const fx of FIXTURES) {
      const file = path.join(ARTICLES_DIR, `${fx.slug}.mdx`);
      await openEntry(page, fx.slug);

      // Title field must be editable (slug-field name input, zh-TW label 標題).
      const titleInput = page.getByLabel(/標題/).first();
      await expect(titleInput).toBeVisible({ timeout: 60_000 });

      // Cover <- hero-1.jpg through the top-level image control (native file
      // chooser; Keystatic renders no persistent <input type=file>).
      await uploadThroughChooser(
        page,
        page.getByRole('button', { name: 'Choose file', exact: true }).first(),
        HERO_SRC
      );
      notes.push(`${fx.slug} cover uploaded`);

      // Figure src <- contact-bg.jpg through the Figure block modal: find the
      // block whose modal shows Width/Height, upload, confirm with Done.
      await uploadFigureThroughModal(page, CONTACT_SRC);
      notes.push(`${fx.slug} figure uploaded`);

      await saveEntry(page, fx.slug);
      const after = readFileSync(file, 'utf8');
      const cover = extractCover(after);
      const figures = extractFigureSrcs(after);
      const poster = extractPoster(after);
      notes.push(`${fx.slug} cover=${cover} figures=${JSON.stringify(figures)} poster=${poster}`);
      // Keystatic 0.6.9 documents top-level fields.image naming as
      // `<fieldKey>.<ext>` under `<publicPath><slug>/` (transformFilename
      // applies only inside MDX editors): the hero-1.jpg bytes migrate via
      // the real top-level image control into the versioned source
      // `assets/articles/<slug>/cover.jpg` but serialize under the managed
      // generated prefix. Byte identity (SHA-256 vs the hero-1.jpg source) is
      // the migration proof — strictly stronger than a basename substring.
      const forcedCover = `/images/generated/articles/${fx.slug}/cover.jpg`;
      // Sharp encodes both full-size uploads before publishing the manifest.
      // On CI this can outlast the default assertion timeout, and teardown
      // would delete the inputs while Sharp is still reading them.
      await expect.poll(() => {
        const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as { items: Record<string, unknown> };
        return manifest.items[`${fx.slug}/cover.jpg`];
      }, { timeout: 90_000, message: `generate article images for ${fx.slug}` }).toBeDefined();
      expect(cover, 'cover must migrate through the real image control to the documented field-key path').toBe(
        forcedCover
      );
      expect(sha256(serializedToSourceAbs(forcedCover)), 'cover bytes must equal hero-1.jpg').toBe(
        sha256(HERO_SRC)
      );
      expect(figures, 'one Figure src must be serialized').toHaveLength(1);
      expect(figures[0], 'Figure src must migrate under the managed prefix').toContain(
        `/images/generated/articles/${fx.slug}/`
      );
      expect(figures[0], 'Figure src must migrate to contact-bg upload').toMatch(/contact-bg\.jpg$/i);
      expect(figures[0], 'Figure path must be uuid-collision-safe').toMatch(new RegExp(`${UUID_RE}-contact-bg\\.jpg$`, 'i'));
      expect(sha256(serializedToSourceAbs(figures[0])), 'figure bytes must equal contact-bg.jpg').toBe(
        sha256(CONTACT_SRC)
      );
      // Model3D.poster stays a text path (no upload, no uuid).
      expect(poster).toBe('/images/generated/hero-1280.webp');
      figureNames.push(path.posix.basename(figures[0]));

      const titles = page.getByLabel(/標題/);
      await titles.first().fill(fx.title);
      const dialog = await openBlockModal(page, '類型');
      await dialog.getByLabel(/標題/).fill(CALLOUT_PROBE);
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(dialog).toBeHidden();
      await saveEntry(page, fx.slug);

      const edited = readFileSync(file, 'utf8');
      expect(parseArticleFrontmatter(edited).data.title).toBe(fx.title);
      expect(edited).toMatch(new RegExp(`<Callout[^>]*title="${CALLOUT_PROBE}"`));
      expect(extractCover(edited)).toBe(forcedCover);
      expect(extractFigureSrcs(edited)).toEqual(figures);
      expect(extractPoster(edited)).toBe(poster);
      expect(edited).toContain('<Model3D src="/models/opt/probe.glb"');
      writeFileSync(path.join(EVIDENCE_DIR, `compat-diff-${fx.slug}.txt`), semanticDiff(after, edited));

      // Keystatic can leave Save enabled even when clicking it is a no-op.
      await page.reload();
      await expect(titles.first()).toHaveValue(fx.title);
      const noOpWrites: string[] = [];
      const captureWrites = (req: import('@playwright/test').Request) => {
        if (req.method() === 'POST' && req.url().endsWith('/api/keystatic/update')) noOpWrites.push(req.url());
      };
      page.on('request', captureWrites);
      await page.getByRole('button', { name: /^save$/i }).click();
      await page.reload();
      await expect(titles.first()).toHaveValue(fx.title);
      page.off('request', captureWrites);
      expect(noOpWrites).toEqual([]);
      expect(readFileSync(file, 'utf8')).toBe(edited);
      expect(sha256(serializedToSourceAbs(forcedCover))).toBe(sha256(HERO_SRC));
      expect(sha256(serializedToSourceAbs(figures[0]))).toBe(sha256(CONTACT_SRC));
    }
    expect(new Set(figureNames).size, 'same-basename uploads must produce distinct filenames').toBe(FIXTURES.length);
  });
});

async function uploadThroughChooser(
  page: import('@playwright/test').Page,
  button: import('@playwright/test').Locator,
  filePath: string,
  settleScope?: import('@playwright/test').Locator
) {
  // Keystatic 0.6.9 image fields render NO persistent <input type="file">: the
  // file input is created transiently (document.createElement('input')) when
  // the visible "Choose file" button is clicked (see
  // node_modules/@keystatic/core/dist/index-*.js "Choose file"). Drive the
  // native file chooser instead of polling for a file input.
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 30_000 }),
    button.click({ timeout: 15_000 })
  ]);
  await chooser.setFiles(filePath);
  // Settle: the uploaded field flips Choose file -> Remove once the value commits.
  const scope = settleScope ?? page;
  await expect
    .poll(async () => scope.getByRole('button', { name: 'Remove', exact: true }).count(), { timeout: 60_000 })
    .toBeGreaterThanOrEqual(1);
}

async function uploadFigureThroughModal(page: Page, filePath: string) {
  const dialog = await openBlockModal(page, '替代文字');
  await uploadThroughChooser(
    page,
    dialog.getByRole('button', { name: 'Choose file', exact: true }).first(),
    filePath,
    dialog
  );
  await dialog.getByRole('button', { name: 'Done' }).first().click({ timeout: 15_000 });
  await expect(dialog).toBeHidden();
}

async function openBlockModal(page: Page, fieldLabel: string) {
  const edits = page.getByRole('button', { name: 'Edit', exact: true });
  await expect(edits.first()).toBeVisible();
  const total = await edits.count();
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < total; i++) {
    await edits.nth(i).click({ timeout: 15_000 });
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
    if (await dialog.getByText(fieldLabel, { exact: true }).first().isVisible()) return dialog;
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  throw new Error(`block Edit modal containing ${JSON.stringify(fieldLabel)} not found`);
}

async function openEntry(page: import('@playwright/test').Page, slug: string) {
  await page.goto('/keystatic', { waitUntil: 'domcontentloaded' });
  await page.getByText('Articles', { exact: false }).first().waitFor({ timeout: 90_000 });
  // Dashboard -> collection entry list.
  const collectionLink = page.getByRole('link', { name: /articles/i }).first();
  try {
    await collectionLink.waitFor({ state: 'visible', timeout: 15_000 });
    await collectionLink.click({ timeout: 15_000 });
  } catch {
    await page.getByText('Articles', { exact: false }).first().click({ timeout: 15_000 });
  }
  await page.getByText(slug, { exact: false }).first().waitFor({ timeout: 60_000 });
  await page.getByText(slug, { exact: false }).first().click({ timeout: 30_000 });
}

async function saveEntry(page: import('@playwright/test').Page, slug: string) {
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url().endsWith('/api/keystatic/update') && res.request().method() === 'POST', { timeout: 15_000 }),
    page.getByRole('button', { name: /^save$/i }).click()
  ]);
  expect(response.status(), `save ${slug}`).toBe(200);
  notes.push(`${slug} save returned ${response.status()}`);
}

function semanticDiff(before: string, after: string): string {
  const b = before.split('\n');
  const a = after.split('\n');
  const out: string[] = [];
  const max = Math.max(b.length, a.length);
  for (let i = 0; i < max; i++) {
    if (b[i] !== a[i]) out.push(`line ${i + 1}:\n- ${b[i] ?? '<eof>'}\n+ ${a[i] ?? '<eof>'}`);
  }
  return out.join('\n');
}
