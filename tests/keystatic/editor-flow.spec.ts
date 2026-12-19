import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

// Keyboard flow, mobile viewport, custom-component modals, and
// screenshots / a11y snapshot / network log evidence.
//
// Runs under playwright.local.config.ts (fixed-port loopback admin:dev).
// Image upload (UUID-distinct) is proven by compat.spec.ts on this same
// server; this file proves what compat does not: keyboard-only operation,
// the 390x844 mobile pass, and Figure/Callout/Model3D modal fields.

const ROOT = process.cwd();
const ARTICLES_DIR = path.join(ROOT, 'content', 'articles');
const EVIDENCE_DIR = path.join(ROOT, '.agent', 'evidence', 'admin-workflow');
const SLUG = `editor-flow-verify-${randomUUID()}`;
const FILE = path.join(ARTICLES_DIR, `${SLUG}.mdx`);
const IMAGE_DIR = path.join(ROOT, 'assets', 'articles', SLUG);
const IMAGE_NAME = 'figure.webp';
const KEYBOARD_TITLE = 'Editor Flow Keyboard Probe Title';
const FIGURE_ALT = '鍵盤流程探測用圖片描述文字';

function fixtureBody(title: string): string {
  return `---\ntitle: '${title}'\ndescription: 'Fixture for keyboard, mobile, and component editor checks.'\ndate: '2026-09-30'\ncategory: basic\ntags: ['editor-flow']\ndraft: true\nauthor: 'NEHS 攝影社'\n---\n\n## Component section\n\n<Figure src="/images/generated/articles/${SLUG}/${IMAGE_NAME}" alt="${FIGURE_ALT}" caption="探測圖說" width={800} height={600} />\n\n<Callout type="note" title="探測提示">\n鍵盤流程探測用提示內容。\n</Callout>\n\n<Model3D src="/models/opt/probe.glb" alt="探測模型描述文字" poster="/images/generated/hero-1280.webp" caption="探測模型" />\n`;
}

test.describe('editor flow: components + keyboard + mobile', () => {
  let ownsFixture = false;
  let ownsImage = false;

  test.beforeAll(async () => {
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    mkdirSync(IMAGE_DIR);
    ownsImage = true;
    copyFileSync(path.join(ROOT, 'public', 'images', 'generated', 'hero-1280.webp'), path.join(IMAGE_DIR, IMAGE_NAME));
    writeFileSync(FILE, fixtureBody('Editor Flow Verify Fixture'), { encoding: 'utf8', flag: 'wx' });
    ownsFixture = true;
  });

  test.afterAll(async () => {
    if (ownsFixture) rmSync(FILE, { force: true });
    if (ownsImage) rmSync(IMAGE_DIR, { recursive: true, force: true });
  });

  test('Figure, Callout and Model3D open their editor fields', async ({ page }, info) => {
    await openEntry(page, SLUG);
    await info.attach('desktop editor entry', {
      body: await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-desktop-entry.png') }), contentType: 'image/png'
    });
    const snapshot = await page.locator('main').first().ariaSnapshot();
    const snapshotPath = path.join(EVIDENCE_DIR, 'flow-a11y-entry.json');
    writeFileSync(snapshotPath, `${JSON.stringify({ url: page.url(), snapshot }, null, 2)}\n`, 'utf8');
    await info.attach('entry accessibility snapshot', { path: snapshotPath, contentType: 'application/json' });
    await expectModalWith(page, '替代文字');
    await expectModalWith(page, '類型');
    await expectModalWith(page, '模型路徑');
  });

  test('typing a new article creates no file until Save', async ({ page }) => {
    const slug = `${SLUG}-new`;
    const file = path.join(ARTICLES_DIR, `${slug}.mdx`);
    const title = 'New Article Save Probe';
    const mutations: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/keystatic/update')) {
        mutations.push(request.url());
      }
    });
    expect(existsSync(file)).toBe(false);
    const duplicateImages = path.join(ROOT, 'assets', 'articles', slug);
    expect(existsSync(duplicateImages)).toBe(false);
    try {
      await page.goto(`/keystatic/collection/articles/create?duplicate=${SLUG}`);
      const titleInput = page.getByRole('textbox', { name: '標題' });
      await titleInput.fill(title);
      const slugInput = page.getByRole('textbox', { name: /slug/i });
      await slugInput.fill(slug);
      await slugInput.press('Tab');
      await expect(titleInput).toHaveValue(title);
      await expect(slugInput).toHaveValue(slug);
      expect(existsSync(file), 'the new article must be absent before Save').toBe(false);
      expect(mutations).toEqual([]);

      await page.getByRole('button', { name: /^create$/i }).click();
      await expect.poll(() => existsSync(file) ? readFileSync(file, 'utf8') : '').toContain(title);
      expect(mutations).toHaveLength(1);
    } finally {
      rmSync(file, { force: true });
      rmSync(duplicateImages, { recursive: true, force: true });
    }
  });

  test('keyboard-only edit leaves the article unchanged until explicit Save', async ({ page }, info) => {
    const dirBefore = new Set(readdirSync(ARTICLES_DIR));
    const bytesBefore = readFileSync(FILE, 'utf8');
    const netLines: string[] = [];
    page.on('request', (request) => netLines.push(`REQ ${request.method()} ${request.url()}`));
    page.on('response', (response) => netLines.push(`RES ${response.status()} ${response.url()}`));

    // Traversal: zero mouse use from a fresh load — Tab until the editor
    // CTA (前往編輯器) is focused, then Enter to activate it.
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: '教學文章編輯' })).toBeVisible();
    await info.attach('desktop admin gateway', {
      body: await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-desktop-admin.png') }), contentType: 'image/png'
    });
    await tabUntilFocused(page, '前往編輯器', 400, 'A');
    await page.keyboard.press('Enter');
    await expectDashboard(page);
    expect(page.url()).toContain('/keystatic');
    await info.attach('desktop editor dashboard', {
      body: await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-desktop-keystatic.png') }), contentType: 'image/png'
    });

    // Setup navigation (mouse) to the entry under test; everything after
    // this line is keyboard-only.
    await openEntry(page, SLUG);
    const titleInput = page.getByLabel(/標題/).first();
    await expect(titleInput).toBeVisible({ timeout: 60_000 });

    // Keyboard-only edit: Tab to the title field, select-all, type.
    // Bidirectional: focus may start after the field (inside the document
    // editor), so Shift+Tab is the fallback direction.
    await page.keyboard.press('Escape');
    await shiftTabUntil(
      page,
      async () => {
        const info = await focusedInfo(page);
        return info?.tag === 'INPUT' && (info.label.includes('標題') ?? false);
      },
      300,
      'title field'
    );
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(KEYBOARD_TITLE, { delay: 10 });
    await expect(titleInput).toHaveValue(KEYBOARD_TITLE);

    // Keyboard-only save: Tab to Save/Update/Create, activate with Enter.
    await shiftTabUntil(
      page,
      async () => {
        const info = await focusedInfo(page);
        if (info?.tag !== 'BUTTON') return false;
        return /^(save|update|create)\b/i.test((info.label || info.text).trim());
      },
      300,
      'save button'
    );
    expect(readFileSync(FILE, 'utf8'), 'typing and leaving the field must not write before Save').toBe(bytesBefore);
    expect(readdirSync(ARTICLES_DIR).filter((name) => !dirBefore.has(name))).toEqual([]);
    // Record exactly what is about to be activated to diagnose focus regressions.
    const saveFocus = await focusedInfo(page);
    const saveHtml = await page
      .evaluate(() => (document.activeElement as HTMLElement | null)?.outerHTML?.slice(0, 300) ?? 'null')
      .catch(() => 'unavailable');
    appendFileSync(
      path.join(EVIDENCE_DIR, 'flow-keyboard-focus.log'),
      `save-target: ${saveFocus?.tag ?? 'null'} | ${(saveFocus?.label ?? '').slice(0, 60)} | ${(saveFocus?.text ?? '').slice(0, 100)} | html=${saveHtml}\n`
    );
    await page.keyboard.press('Enter');
    await expect.poll(() => readFileSync(FILE, 'utf8'), { timeout: 20_000 }).toContain(KEYBOARD_TITLE);
    const logPath = path.join(EVIDENCE_DIR, 'flow-network.log');
    writeFileSync(logPath, `${netLines.join('\n')}\n`, 'utf8');
    await info.attach('keyboard flow network log', { path: logPath, contentType: 'text/plain' });

    // Restore + stray guard: the save must update the entry in place.
    const dirAfter = readdirSync(ARTICLES_DIR);
    const strays = dirAfter.filter((name) => !dirBefore.has(name));
    expect(strays, `keyboard save must not create stray files: ${strays.join(',')}`).toEqual([]);
    writeFileSync(FILE, bytesBefore, 'utf8');
  });

  test.describe('mobile 390x844 full pass', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('admin + editor + entry render on mobile', async ({ page }) => {
      await page.goto('/admin', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: '教學文章編輯' })).toBeVisible();
      await expect(page.getByRole('link', { name: '前往編輯器' })).toBeVisible();
      await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-mobile-admin.png') });
      await page.getByText('內文與圖片操作').click();
      const guide = await page.locator('details[open]').innerText();
      expect.soft(guide).toContain('ComparisonFigure');
      expect(guide).not.toMatch(/三種自訂區塊|寬度|高度/);

      await page.goto('/keystatic', { waitUntil: 'domcontentloaded' });
      await expectDashboard(page);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-mobile-keystatic.png') });

      await openEntry(page, SLUG);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, 'flow-mobile-entry.png') });
    });
  });
});

type FocusedInfo = { tag: string; label: string; text: string } | null;

async function focusedInfo(page: Page): Promise<FocusedInfo> {
  // Accessible-name computation mirrors getByLabel: aria-label, then
  // aria-labelledby, then an associated <label>, then placeholder. The
  // Keystatic title field names itself via a wrapping/associated label, so
  // reading only aria-label would report it as unnamed (and a Tab walk
  // would pass straight over the match it is looking for).
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    let label = el.getAttribute('aria-label') ?? '';
    if (!label) {
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        label = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ');
      }
    }
    if (!label && (el as HTMLInputElement).id) {
      try {
        const associated = document.querySelector(`label[for="${CSS.escape((el as HTMLInputElement).id)}"]`);
        if (associated?.textContent) label = associated.textContent;
      } catch {
        // ignore selector edge cases
      }
    }
    if (!label) {
      const wrapping = el.closest('label');
      if (wrapping?.textContent) label = wrapping.textContent;
    }
    if (!label) label = el.getAttribute('placeholder') ?? '';
    const text = `${label} ${(el.textContent ?? '').slice(0, 80)}`;
    return { tag: el.tagName, label, text };
  });
}

async function tabUntil(page: Page, done: () => Promise<boolean>, max: number, label: string): Promise<number> {
  const trail: string[] = [];
  for (let i = 0; i < max; i++) {
    if (await done()) return i;
    const info = await focusedInfo(page);
    if (i % 25 === 0) trail.push(`tab ${i}: ${info?.tag ?? 'null'} | ${info?.label ?? ''} | ${(info?.text ?? '').slice(0, 60)}`);
    await page.keyboard.press('Tab');
  }
  const last = await focusedInfo(page);
  throw new Error(
    `keyboard target ${JSON.stringify(label)} not reached within ${max} Tabs ` +
      `(last focus: ${last?.tag ?? 'null'} | ${last?.label ?? ''} | ${(last?.text ?? '').slice(0, 80)}; trail: ${trail.join(' ;; ')})`
  );
}

async function shiftTabUntil(page: Page, done: () => Promise<boolean>, max: number, label: string): Promise<number> {
  // Bidirectional fallback: when focus starts AFTER the target (e.g. inside
  // the document editor), forward Tab walks away from it — Shift+Tab walks
  // back. Trying both directions keeps the proof independent of wherever
  // the previous mouse click left focus.
  try {
    return await tabUntil(page, done, max, `${label} (forward)`);
  } catch (forwardError) {
    const trail: string[] = [];
    for (let i = 0; i < max; i++) {
      if (await done()) return i;
      if (i % 25 === 0) {
        const info = await focusedInfo(page);
        trail.push(`shift-tab ${i}: ${info?.tag ?? 'null'} | ${(info?.text ?? '').slice(0, 60)}`);
      }
      await page.keyboard.press('Shift+Tab');
    }
    const last = await focusedInfo(page);
    throw new Error(
      `${(forwardError as Error).message} :: backward also failed (${label}; last focus: ${last?.tag ?? 'null'} | ${(last?.text ?? '').slice(0, 80)}; trail: ${trail.join(' ;; ')})`
    );
  }
}

async function tabUntilFocused(page: Page, needle: string, max: number, tag?: string): Promise<number> {
  return tabUntil(
    page,
    async () => {
      const info = await focusedInfo(page);
      if (tag && info?.tag !== tag) return false;
      return info?.text.includes(needle) ?? false;
    },
    max,
    `focus containing ${JSON.stringify(needle)}`
  );
}

/** Dashboard readiness on any viewport (mobile collapses some headings). */
async function expectDashboard(page: Page): Promise<void> {
  const link = page.getByRole('link', { name: /articles/i }).first();
  try {
    await expect(link).toBeVisible({ timeout: 30_000 });
    return;
  } catch {
    // Fall through to the heading text (desktop shape).
  }
  await expect(page.getByText('Articles', { exact: false }).first()).toBeVisible({ timeout: 90_000 });
}

async function openEntry(page: Page, slug: string): Promise<void> {
  await page.goto('/keystatic', { waitUntil: 'domcontentloaded' });
  await expectDashboard(page);
  const collectionLink = page.getByRole('link', { name: /articles/i }).first();
  try {
    await collectionLink.waitFor({ state: 'visible', timeout: 15_000 });
    await collectionLink.click({ timeout: 15_000 });
  } catch {
    await page.getByText('Articles', { exact: false }).first().click({ timeout: 15_000 });
  }
  await page.getByText(slug, { exact: false }).first().waitFor({ timeout: 60_000 });
  await page.getByText(slug, { exact: false }).first().click({ timeout: 30_000 });
  // The entry route transition shows a loading spinner: wait for the
  // out-of-editor title field so every caller starts from a loaded entry.
  await expect(page.getByLabel(/標題/).first()).toBeVisible({ timeout: 90_000 });
}

async function expectModalWith(page: Page, needle: string): Promise<void> {
  // Open component-block Edit modals in document order until the dialog
  // shows the discriminating label; confirm with Done (closed modals linger
  // hidden in DOM, so every candidate is checked for visibility and Escape
  // resets between attempts).
  const edits = page.getByRole('button', { name: 'Edit', exact: true });
  await edits.first().waitFor({ state: 'visible', timeout: 90_000 });
  const total = await edits.count();
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < total; i++) {
    await edits.nth(i).click({ timeout: 15_000 });
    const done = dialog.getByRole('button', { name: 'Done' });
    await expect(done).toBeVisible();
    if (await dialog.getByText(needle, { exact: false }).first().isVisible()) {
      await done.click();
      await expect(dialog).toBeHidden();
      return;
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  throw new Error(`block Edit modal containing ${JSON.stringify(needle)} not found`);
}
