import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import matter from 'gray-matter';

import { ARTICLE_IMAGE_MAX_BYTES, figureTransformFilename } from '../../lib/keystatic/image-naming';
import {
  buildMissingSecretsResponse,
  getGithubSecretsStatus,
  getStorageKind,
  isLocalMode
} from '../../lib/keystatic/storage';

const ROOT = process.cwd();
const ARTICLES_DIR = path.join(ROOT, 'content', 'articles');
// Editor-managed sources: Keystatic writes versioned originals directly here
// (ADR-0004); generated derivatives live gitignored under
// public/images/generated/articles/.
const ASSETS_DIR = path.join(ROOT, 'assets', 'articles');
const GENERATED_DIR = path.join(ROOT, 'public', 'images', 'generated', 'articles');
const MANIFEST_FILE = path.join(ROOT, 'public', 'images', 'generated', 'articles.manifest.json');
const HERO_SRC = path.join(ROOT, 'assets', 'sources', 'hero-1.jpg');
const CONTACT_SRC = path.join(ROOT, 'assets', 'sources', 'contact-bg.jpg');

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
  const cover = matter(mdx).data.cover;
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
const imageSerializations: Record<string, { cover: string | null; figures: string[]; poster: string | null }> = {};

test.describe('keystatic compat gate (local loopback)', () => {
  test.beforeAll(async () => {
    mkdirSync(path.join(ROOT, '.omo', 'evidence'), { recursive: true });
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
      path.join(ROOT, '.omo', 'evidence', 'task-1-playwright-notes.log'),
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

  for (const fx of FIXTURES) {
    test(`migrate ${fx.title} through real image controls`, async ({ page }) => {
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
      // Wait for the watcher to finish the uploaded sources before teardown
      // removes that run's generated output and manifest rows.
      await expect.poll(() => {
        const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as { items: Record<string, unknown> };
        return manifest.items[`${fx.slug}/cover.jpg`];
      }).toBeDefined();
      expect(cover, 'cover must migrate through the real image control to the documented field-key path').toBe(
        forcedCover
      );
      expect(sha256(serializedToSourceAbs(forcedCover)), 'cover bytes must equal hero-1.jpg').toBe(
        sha256(HERO_SRC)
      );
      expect(figures.length, 'Figure src must exist').toBeGreaterThanOrEqual(1);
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
      // Uploaded bytes must exist on disk as versioned sources under assets/.
      for (const p of [cover, ...figures].filter(Boolean) as string[]) {
        const abs = serializedToSourceAbs(p);
        expect(existsSync(abs), `versioned source must exist: ${p}`).toBe(true);
      }
      imageSerializations[fx.slug] = { cover, figures, poster };

      // Keystatic can leave Save enabled even when clicking it is a no-op.
      const h1 = sha256(file);
      const noOpWrites: string[] = [];
      page.on('request', (req) => {
        if (req.method() === 'POST' && req.url().endsWith('/api/keystatic/update')) noOpWrites.push(req.url());
      });
      await page.getByRole('button', { name: /^save$/i }).click();
      await page.reload();
      await expect(page.getByLabel(/標題/).first()).toHaveValue('Compat Gate Upload Fixture');
      expect(noOpWrites).toEqual([]);
      const h2 = sha256(file);
      notes.push(`${fx.slug} noop h1=${h1} h2=${h2}`);
      expect(h2).toBe(h1);
    });

    test(`exact title + Callout delta on ${fx.title}`, async ({ page }) => {
      const file = path.join(ARTICLES_DIR, `${fx.slug}.mdx`);
      const before = readFileSync(file, 'utf8');
      const beforeHash = sha256(file);
      await openEntry(page, fx.slug);

      const titles = page.getByLabel(/標題/);
      await expect(titles.first()).toBeVisible({ timeout: 60_000 });
      await titles.first().fill(fx.title);
      // First Callout block title lives inside its Edit modal (discriminated
      // by the Type field); the newly appeared Title input is the modal's.
      const titleCountBefore = await titles.count();
      await editFirstBlockWith(page, 'Callout', async () => {
        const modalTitle = page.getByLabel(/標題/).nth(titleCountBefore);
        await modalTitle.waitFor({ state: 'visible', timeout: 30_000 });
        await modalTitle.fill(CALLOUT_PROBE);
      });
      notes.push(`${fx.slug} callout title edited`);

      await saveEntry(page, fx.slug);
      const after = readFileSync(file, 'utf8');
      expect(after).toContain(fx.title);
      expect(after).toContain(CALLOUT_PROBE);
      expect(sha256(file)).not.toBe(beforeHash);
      // Image serializations must be preserved across the delta save.
      const prev = imageSerializations[fx.slug];
      if (prev) {
        expect(extractCover(after)).toBe(prev.cover);
        expect(extractFigureSrcs(after)).toEqual(prev.figures);
      }
      expect(extractPoster(after)).toBe('/images/generated/hero-1280.webp');
      // Semantic diff for evidence (title + callout lines only, plus prior image migration).
      const diffPath = path.join(ROOT, '.omo', 'evidence', `task-1-diff-${fx.slug}.txt`);
      mkdirSync(path.dirname(diffPath), { recursive: true });
      writeFileSync(diffPath, semanticDiff(before, after));
      void diffPath;
    });
  }

  test('same-basename Figure uploads stay collision-safe across entries', async () => {
    const a = imageSerializations[FIXTURES[0].slug]?.figures[0];
    const b = imageSerializations[FIXTURES[1].slug]?.figures[0];
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    notes.push(`cross-entry figures a=${a} b=${b}`);
    expect(a).not.toBe(b);
    expect(a).toMatch(/contact-bg\.jpg$/i);
    expect(b).toMatch(/contact-bg\.jpg$/i);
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

async function uploadFigureThroughModal(page: import('@playwright/test').Page, filePath: string) {
    // The Figure block lives inside the MDX document editor: open each block
  // Edit modal in document order until the dialog shows the Figure schema
  // (寬度/高度 labels, zh-TW). Confirm with the dialog's Done button.
  const edits = page.getByRole('button', { name: 'Edit', exact: true });
  const total = await edits.count();
  const dialog = page.getByRole('dialog');
  let opened = false;
  for (let i = 0; i < total; i++) {
    await edits.nth(i).click({ timeout: 15_000 });
    await page.waitForTimeout(1_500);
    const widthVisible = await dialog.getByText('寬度', { exact: true }).first().isVisible().catch(() => false);
    const heightVisible = await dialog.getByText('高度', { exact: true }).first().isVisible().catch(() => false);
    if (widthVisible || heightVisible) {
      opened = true;
      break;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1_000);
  }
  if (!opened) throw new Error('Figure block Edit modal (寬度/高度) not found');
  // Fixture Figure src points outside the image directory, so the modal shows
  // Choose file; defensively clear a stale value first (dialog-scoped only).
  const modalRemove = dialog.getByRole('button', { name: 'Remove', exact: true });
  if ((await modalRemove.count()) > 0) {
    await modalRemove.first().click({ timeout: 15_000 });
    await expect
      .poll(async () => dialog.getByRole('button', { name: 'Choose file', exact: true }).count(), { timeout: 30_000 })
      .toBeGreaterThanOrEqual(1);
  }
  await uploadThroughChooser(
    page,
    dialog.getByRole('button', { name: 'Choose file', exact: true }).first(),
    filePath,
    dialog
  );
  await dialog.getByRole('button', { name: 'Done' }).first().click({ timeout: 15_000 });
  await page.waitForTimeout(1_500);
}

async function editFirstBlockWith(
  page: import('@playwright/test').Page,
  label: string,
  fn: () => Promise<void>
) {
  // Open component-block Edit modals in document order; the Callout schema is
  // discriminated by its 類型 (Type) select field (Figure/Model3D have no 類型).
  // Confirm with the dialog's Done button so the modal Title edit commits.
  const edits = page.getByRole('button', { name: 'Edit', exact: true });
  const total = await edits.count();
  const dialog = page.getByRole('dialog');
  let opened = false;
  for (let i = 0; i < total; i++) {
    await edits.nth(i).click({ timeout: 15_000 });
    await page.waitForTimeout(1_500);
    if (label === 'Callout') {
      const typeVisible = await dialog.getByText('類型', { exact: true }).first().isVisible().catch(() => false);
      if (typeVisible) {
        opened = true;
        break;
      }
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1_000);
  }
  if (!opened) throw new Error(`${label} block Edit modal not found`);
  await fn();
  await dialog.getByRole('button', { name: 'Done' }).first().click({ timeout: 15_000 });
  await page.waitForTimeout(1_500);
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
