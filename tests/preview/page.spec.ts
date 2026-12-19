/**
 * `/preview` browser gate.
 *
 * QUOTA CONTRACT: unauthenticated `api.github.com` allows 60 req/hr per
 * origin IP. Dozens of local runs exhaust it, and then EVERY live assertion
 * fails with the rate-limit message instead of its expected text (proven
 * 2026-10-01: the 404 test received "已達 GitHub 未登入讀取配額…" instead of
 * "找不到"). So exactly ONE test in this file is live (the desktop
 * happy-path, marked LIVE below); every other test stubs its GitHub traffic
 * with `page.route` and asserts the exact honest zh-TW UI. If the LIVE test
 * fails with the quota message, the app is fine — wait for the hourly reset
 * and re-run; do NOT "fix" it by weakening assertions.
 *
 * The opt-in GitHub test fetches the committed light-study fixture from
 * the public GitHub repo (branch `main`) and asserts the client renderer
 * produces the production structure: title, heading order,
 * Callout/Figure presence, noindex, and the
 * saved-commits-only honesty note. Error states (missing slug, stalled
 * connection, malformed slug) are asserted in Traditional Chinese.
 */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

const EXPECTED_H2 = ['觀察光線', '比較陰影', '記錄設定', '回顧'];

function renderedStructure(body: Locator) {
  return body.evaluate((element) => ({
    headings: [...element.querySelectorAll('h2, h3, h4')].map((heading) => ({
      tag: heading.tagName,
      text: heading.textContent,
      id: heading.id
    })),
    callouts: [...element.querySelectorAll('aside[data-type]')].map((aside) => aside.getAttribute('data-type')),
    images: [...element.querySelectorAll('figure img')].map((img) => img.getAttribute('alt')),
    links: [...element.querySelectorAll('a[href]')].map((link) => link.getAttribute('href')),
    tableRows: [...element.querySelectorAll('table tr')].map((row) => row.textContent)
  }));
}

// Minimal stubbed article for the content-rendering check: no cover,
// no images, so the only GitHub traffic is the stubbed MDX fetch.
const MOBILE_FIXTURE_H2 = ['夾具小節一', '夾具小節二'];
const MOBILE_FIXTURE_MDX = [
  '---',
  'title: 行動版夾具標題',
  'description: 行動版夾具描述文字，用於驗證窄視窗可讀渲染。',
  "date: '2026-09-02'",
  'category: basic',
  "tags: ['夾具']",
  'draft: true',
  "author: '夾具作者'",
  '---',
  '## 夾具小節一',
  '',
  '夾具段落一，用於驗證窄視窗下的內文可讀性。',
  '',
  '## 夾具小節二',
  '',
  '夾具段落二，用於驗證窄視窗下的內文可讀性。',
  '',
  '- 確認光線方向',
  '',
  '1. 設定快門速度',
  '',
  '```js',
  'const iso = 400;',
  '```',
  ''
].join('\n');

// 1×1 transparent PNG: proves the original-fallback <img> renders real
// pixels without shipping any fixture file.
const STUB_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const PHOTO_PATH = '/images/generated/articles/preview-fixture/branch-photo.jpg';
const PHOTO_REQUEST = /\/contents\/assets\/articles\/preview-fixture\/branch-photo\.jpg\?/;
const MODEL_PATH = '/models/opt/preview-fixture.glb';
const MODEL_DESCRIPTION = '測試相機機身的立體模型';
const ARTICLE_REQUEST = /\/contents\/content\/articles\//;
const CORS = { 'Access-Control-Allow-Origin': '*' };
const FAR_CONTENT = '用不同角度觀察相機機身與鏡頭的位置。\n\n'.repeat(60);

function fixture(body: string, title = '相機機身預覽') {
  return `${MOBILE_FIXTURE_MDX.split('\n---\n')[0].replace('行動版夾具標題', title)}\n---\n\n${body}\n`;
}

function fulfillArticle(route: Route, body: string) {
  return route.fulfill({ body, contentType: 'text/plain; charset=utf-8', headers: CORS });
}

async function submitArticle(page: Page, slug: string) {
  const input = page.getByRole('textbox', { name: '文章 slug' });
  await input.fill(slug);
  await input.press('Enter');
}

async function makeGlb() {
  const document = new Document();
  const buffer = document.createBuffer();
  // A tetrahedron is enough to exercise the real loader and renderer.
  const positions = new Float32Array([-1, -1, 1, 1, -1, 1, 0, 1, 0, 0, -1, -1]);
  const faces = new Uint16Array([0, 1, 2, 1, 3, 2, 3, 0, 2, 0, 3, 1]);
  const primitive = document.createPrimitive()
    .setAttribute('POSITION', document.createAccessor().setType('VEC3')
      .setArray(positions).setBuffer(buffer))
    .setIndices(document.createAccessor().setType('SCALAR')
      .setArray(faces).setBuffer(buffer));
  document.createScene().addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)));
  return Buffer.from(await new NodeIO().writeBinary(document));
}

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

test.beforeEach(async ({ page }, info) => {
  if (!info.tags.includes('@live')) {
    // Individual tests register their fixtures after this catch-all.
    await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\//, (route) => route.abort());
  }
});

test.describe('branch preview submissions', () => {
  test('an undefined MDX component leaves the form usable for the next article', async ({ page }) => {
    await page.route(ARTICLE_REQUEST, (route) => fulfillArticle(route, route.request().url().includes('/typo.mdx')
      ? fixture(`<Model3d src="${MODEL_PATH}" alt="${MODEL_DESCRIPTION}" />`)
      : fixture('## 已修正的文章')));
    await page.goto('/preview?slug=typo');
    await expect(page.getByRole('alert').filter({ hasText: 'Model3d' })).toContainText('元件', { timeout: 7_000 });
    await expect(page.getByRole('textbox', { name: '分支名稱' })).toBeVisible();
    await submitArticle(page, 'corrected');
    await expect(page.getByRole('heading', { name: '已修正的文章' })).toBeVisible();
    await expect(page.getByText(/元件.*Model3d/)).toHaveCount(0);
  });

  test('a newer submission cancels an older request and keeps its result', async ({ page }) => {
    const olderUrl = /\/older\.mdx\?/;
    const { promise: releaseOlder, resolve } = Promise.withResolvers<void>();
    await page.route(ARTICLE_REQUEST, async (route) => {
      if (olderUrl.test(route.request().url())) {
        await releaseOlder;
        await fulfillArticle(route, fixture('較舊內容', '較舊文章')).catch(() => {});
      } else {
        await fulfillArticle(route, fixture('## 較新內容', '較新文章'));
      }
    });
    await page.goto('/preview');
    const olderRequested = page.waitForRequest(olderUrl);
    await submitArticle(page, 'older');
    await olderRequested;
    const cancelled = page.waitForEvent('requestfailed', {
      predicate: (request) => olderUrl.test(request.url()),
      timeout: 7_000
    });
    try {
      await Promise.all([cancelled, submitArticle(page, 'newer')]);
      await expect(page.getByRole('heading', { name: '較新內容' })).toBeVisible();
    } finally {
      resolve();
    }
    await expect(page.locator('[data-preview-article]')).toHaveAttribute('data-preview-article', 'newer');
    await expect(page.getByRole('alert').filter({ hasText: '逾時' })).toHaveCount(0);
  });

  test('comparison zoom enlarges landscape photos and keeps the reading position on Escape', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const width = 900, height = 660;
    const body = await sharp({ create: { width, height, channels: 3, background: '#e62' } }).jpeg().toBuffer();
    await page.route(ARTICLE_REQUEST, route => fulfillArticle(route, fixture(
      `<ComparisonFigure leftSrc="${PHOTO_PATH}" leftAlt="左圖" leftLabel="A" rightSrc="${PHOTO_PATH}" rightAlt="右圖" rightLabel="B" />\n\n${FAR_CONTENT}`
    )));
    await page.route(/articles\.manifest\.json$/, route => route.fulfill({
      json: { items: { 'preview-fixture/branch-photo.jpg': { width, height, widths: [] } } }
    }));
    await page.route(PHOTO_PATH, route => route.fulfill({ body, contentType: 'image/jpeg' }));
    await page.goto('/preview?slug=photo');
    const trigger = page.getByRole('button', { name: '放大A：左圖' });
    await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const thumbnail = (await trigger.locator('img').boundingBox())!;
    const position = await page.evaluate(() => scrollY);
    await trigger.click();
    const image = page.getByRole('dialog').locator('img');
    await image.evaluate((img: HTMLImageElement) => img.decode());
    const box = (await image.boundingBox())!;
    expect.soft(Math.min(box.height, box.width * height / width)).toBeGreaterThan(thumbnail.height);
    await page.mouse.wheel(0, 950);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    expect.soft(await page.evaluate(() => scrollY)).toBe(position);
    await expect(trigger).toBeInViewport({ timeout: 1000 });
  });

  test('a portrait original and its caption share the published figure height cap', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const body = await sharp({ create: { width: 800, height: 1000, channels: 3, background: '#e62' } }).jpeg().toBuffer();
    await page.route(ARTICLE_REQUEST, route => fulfillArticle(route, fixture(
      `<Figure src="${PHOTO_PATH}" alt="分支原圖" caption="圖說" />`
    )));
    await page.route(/articles\.manifest\.json$/, route => route.fulfill({ json: { items: {} } }));
    await page.route(PHOTO_REQUEST, route => route.fulfill({ body, headers: CORS, contentType: 'image/jpeg' }));
    await page.goto('/preview?slug=portrait');
    const figure = page.locator('figure');
    await figure.scrollIntoViewIfNeeded();
    await figure.locator('img').evaluate((img: HTMLImageElement) => img.decode());
    await expect.poll(async () => (await figure.locator('img').boundingBox())!.height).toBeCloseTo(792, 0);
    expect((await figure.locator('figcaption').boundingBox())!.width).toBeCloseTo(634, 0);
  });

  test('comparison photos cover the menu and show focus only for keyboard use', async ({ page, hasTouch }) => {
    await page.route(ARTICLE_REQUEST, (route) => fulfillArticle(route, fixture(
      `<ComparisonFigure leftSrc="${PHOTO_PATH}" leftAlt="左圖" leftLabel="A" rightSrc="${PHOTO_PATH}" rightAlt="右圖" rightLabel="B" />`
    )));
    await page.route(/articles\.manifest\.json$/, (route) => route.fulfill({ json: { items: {} } }));
    await page.route(PHOTO_REQUEST, (route) => route.fulfill({
      contentType: 'image/png', headers: CORS, body: Buffer.from(STUB_PNG_B64, 'base64')
    }));
    await page.goto('/preview?slug=photo');
    const photo = page.getByRole('button', { name: '放大A：左圖' });
    const close = page.getByRole('dialog').getByRole('button');
    const menu = page.getByRole('button', { name: '開啟選單' });
    await expect(menu).toBeVisible();
    const clip = (await menu.boundingBox())!;
    await photo.press('Enter');
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Escape');
    await expect(photo).toBeFocused();
    await expect(photo).toHaveCSS('outline-style', 'solid');

    if (hasTouch) await photo.tap();
    else await photo.click();
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS('outline-style', 'none', { timeout: 1000 });
    await expect(close).toHaveAccessibleName('關閉');
    // A covered button still has a layout box. Hiding it must not change any visible pixels.
    const corner = await page.screenshot({ clip });
    const withoutMenu = await page.screenshot({ clip, style: '.site-nav-trigger { visibility: hidden !important }' });
    expect(corner.equals(withoutMenu), 'the menu shows through the lightbox').toBe(true);
    expect(await page.getByRole('dialog').evaluate((dialog, box) =>
      dialog.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)), clip
    )).toBe(true);
    if (hasTouch) await close.tap();
    else await close.click();
    await expect(photo).toBeFocused();
    await expect(photo).toHaveCSS('outline-style', 'none');
    await menu.click();
    await expect(page.getByRole('navigation', { name: '網站主要導覽' })).toBeVisible();
  });

  test('a distant original waits until nearby', async ({ page }) => {
    await page.route(ARTICLE_REQUEST, (route) => fulfillArticle(route, fixture(
      `${FAR_CONTENT}<Figure src="${PHOTO_PATH}" alt="分支原圖" />`
    )));
    await page.route(/articles\.manifest\.json$/, (route) => route.fulfill({ json: { items: {} } }));
    const requests: string[] = [];
    await page.route(PHOTO_REQUEST, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'image/png', headers: CORS, body: Buffer.from(STUB_PNG_B64, 'base64') });
    });
    await page.goto('/preview?slug=photo');
    const figure = page.locator('[data-preview-body] figure');
    await expect(figure).toBeAttached();
    await expect(figure).not.toBeInViewport();
    // Confirm no original request after the distant figure has rendered.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(requests).toEqual([]);
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.getByRole('img', { name: '分支原圖' })).toHaveAttribute('src', /^blob:/);
    expect(requests).toHaveLength(1);
  });

  test('editing the branch keeps an already loaded original without fetching it again', async ({ page }) => {
    await page.route(ARTICLE_REQUEST, (route) => fulfillArticle(route, fixture(
      `<Figure src="${PHOTO_PATH}" alt="分支原圖" />`
    )));
    await page.route(/articles\.manifest\.json$/, (route) => route.fulfill({ json: { items: {} } }));
    const requests: string[] = [];
    await page.route(PHOTO_REQUEST, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'image/png', headers: CORS, body: Buffer.from(STUB_PNG_B64, 'base64') });
    });
    await page.goto('/preview?slug=photo');
    const figure = page.locator('[data-preview-body] figure');
    await figure.scrollIntoViewIfNeeded();
    const photo = figure.getByRole('img', { name: '分支原圖' });
    await expect(photo).toHaveAttribute('src', /^blob:/);
    const originalUrl = (await photo.getAttribute('src'))!;
    const count = requests.length;
    await page.getByRole('textbox', { name: '分支名稱' }).pressSequentially('abc');
    await expect(photo).toHaveAttribute('src', originalUrl, { timeout: 3_000 });
    expect(requests).toHaveLength(count);
  });
});

test.describe('preview Model3D', () => {
  async function openModel(page: Page, { poster = false, autoRotate = false, distant = false } = {}) {
    const model = `<Model3D src="${MODEL_PATH}" alt="${MODEL_DESCRIPTION}"${autoRotate ? ' autoRotate' : ''}${
      poster ? ' poster="/images/generated/hero-1280.webp"' : ''
    } />`;
    await page.route(ARTICLE_REQUEST, (route) => fulfillArticle(route, fixture(`${distant ? FAR_CONTENT : ''}${model}`)));
    await page.goto('/preview?slug=model&branch=preview%2Feditor');
    const figure = page.locator('figure.article-model');
    await expect(figure).toBeAttached();
    return figure;
  }

  test('a distant model waits until nearby, then shows loading and ready states', async ({ page }) => {
    const glb = await makeGlb();
    const { promise: releaseModel, resolve } = Promise.withResolvers<void>();
    let requests = 0;
    await page.route(`**${MODEL_PATH}`, async (route) => {
      requests++;
      await releaseModel;
      await route.fulfill({ body: glb, contentType: 'model/gltf-binary' });
    });
    const figure = await openModel(page, { distant: true });
    try {
      await expect(figure).not.toBeInViewport();
      expect(await page.evaluate(() => Boolean(customElements.get('model-viewer')))).toBe(false);
      expect(requests).toBe(0);
      await figure.scrollIntoViewIfNeeded();
      await expect(figure.getByRole('status').filter({ hasText: '3D 預覽載入中' })).toBeVisible({ timeout: 7_000 });
      await expect(figure.getByText(/拖曳旋轉/)).toHaveCount(0);
      await expect.poll(() => requests).toBe(1);
    } finally {
      resolve();
    }
    await expect(figure.getByText(/拖曳旋轉/)).toBeVisible();
    await expect(figure.getByRole('status').filter({ hasText: '3D 預覽載入中' })).toHaveCount(0);
  });

  test('model failure stays visible after pointer input and can be retried', async ({ page, hasTouch }) => {
    const glb = await makeGlb();
    const { promise: releaseModel, resolve } = Promise.withResolvers<void>();
    let requests = 0;
    await page.route(/\/models\/opt\/preview-fixture\.glb(?:\?|$)/, async (route) => {
      if (++requests === 1) {
        await releaseModel;
        await route.fulfill({ status: 404 });
      } else {
        await route.fulfill({ body: glb, contentType: 'model/gltf-binary' });
      }
    });
    const figure = await openModel(page);
    try {
      if (hasTouch) await figure.tap();
      else await figure.click();
      await expect.poll(() => requests).toBe(1);
    } finally {
      resolve();
    }
    const error = figure.getByText('3D 預覽無法載入');
    // Playwright considers opacity:0 visible; specifically check the faded state.
    await expect(error).toHaveCSS('opacity', '1', { timeout: 7_000 });
    await expect(figure.getByRole('alert')).toContainText('3D 預覽無法載入');
    await figure.getByRole('button', { name: '重新載入' }).click();
    await expect(figure.getByText(/拖曳旋轉/)).toBeVisible();
    expect(requests).toBe(2);
  });

  test('without WebGL2 the poster and description remain and the viewer never loads', async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
        if (type.startsWith('webgl')) return null;
        return Reflect.apply(getContext, this, [type, options]);
      } as typeof getContext;
    });
    let requests = 0;
    const glb = await makeGlb();
    await page.route(`**${MODEL_PATH}`, (route) => {
      requests++;
      return route.fulfill({ body: glb, contentType: 'model/gltf-binary' });
    });
    const figure = await openModel(page, { poster: true });
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.getByText(/無法顯示 3D/)).toBeVisible({ timeout: 7_000 });
    await expect(figure.getByText(MODEL_DESCRIPTION)).toBeVisible();
    await expect(figure.locator('img')).toBeVisible();
    expect(await page.evaluate(() => Boolean(customElements.get('model-viewer')))).toBe(false);
    expect(requests).toBe(0);
  });

  test('reduced motion disables automatic rotation and camera prompts and responds to changes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const glb = await makeGlb();
    await page.route(`**${MODEL_PATH}`, (route) => route.fulfill({ body: glb, contentType: 'model/gltf-binary' }));
    const figure = await openModel(page, { autoRotate: true });
    await figure.scrollIntoViewIfNeeded();
    const viewer = figure.locator('model-viewer');
    const properties = () => viewer.evaluate((element) => {
      const model = element as HTMLElement & { loaded?: boolean; autoRotate?: boolean; interactionPrompt?: string };
      return { loaded: model.loaded, rotate: model.autoRotate, prompt: model.interactionPrompt };
    });
    await expect.poll(properties, { timeout: 15_000 }).toMatchObject({ loaded: true, rotate: false, prompt: 'none' });
    await expect(figure.getByText(/拖曳旋轉/)).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(properties).toMatchObject({ loaded: true, rotate: true, prompt: 'auto' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(properties).toMatchObject({ loaded: true, rotate: false, prompt: 'none' });
  });
});

test.describe('preview renders committed article like production', () => {
  test('preview renders only in the browser and is excluded from crawler discovery', async ({ request }) => {
    const preview = await request.get('/preview');
    expect(preview.status()).toBe(200);
    const html = await preview.text();
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"');
    expect(html).not.toMatch(/<[^>]+\bdata-preview-root(?:[=\s>])/);

    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const directives = await robots.text();
    expect(directives).toMatch(/^Disallow:\s*\/preview\s*$/m);
    expect(directives).not.toMatch(/^Allow:\s*\/preview(?:[\s/]|$)/m);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toMatch(/<loc>https?:\/\/[^<]+\/tutorial<\/loc>/);
    expect(xml).not.toMatch(/<loc>https?:\/\/[^/<]+\/preview(?:[/?#<])/);
  });

  test('rendered structure matches the tutorial and article links stay readable', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const mdx = readFileSync('content/articles/light-study.mdx', 'utf8');
    const bodyLinkHref = '#fixture-body-link';
    const bodyLinkText = '一般內文連結';
    const expectStyle = expect.configure({ soft: true, timeout: 3_000 });
    await page.route('https://api.github.com/**/contents/content/articles/light-study.mdx?*', (route) =>
      route.fulfill({
        contentType: 'text/plain; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: `${mdx}\n\n[${bodyLinkText}](${bodyLinkHref})\n`
      })
    );
    await page.goto('/tutorial/light-study');
    const tutorialBody = page.getByRole('heading', { name: EXPECTED_H2[0], exact: true }).locator('..');
    await expect(tutorialBody.locator('h2')).toHaveText(EXPECTED_H2);
    const tutorial = await renderedStructure(tutorialBody);
    for (const { id } of tutorial.headings) {
      expect(id).not.toBe('');
    }
    expect(tutorial.callouts).toHaveLength(2);
    expect(tutorial.images).toHaveLength(1);
    expect(tutorial.tableRows.length).toBeGreaterThan(1);
    await expectPlainHeadings(tutorialBody);

    await page.goto('/preview?slug=light-study&branch=main');
    const previewBody = page.locator('[data-preview-body]');
    await expect(previewBody.locator('h2')).toHaveText(EXPECTED_H2);
    expect(await renderedStructure(previewBody)).toEqual({
      ...tutorial,
      links: [...tutorial.links, bodyLinkHref]
    });
    await expectPlainHeadings(previewBody);

    const bodyLink = previewBody.getByRole('link', { name: bodyLinkText, exact: true });
    const bodyLinkColor = await bodyLink.evaluate((link) => getComputedStyle(link).color);
    await bodyLink.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(bodyLink).toBeFocused();
    await expectActiveLinkStyle(bodyLink, bodyLinkColor, 'body link on keyboard focus');
    await page.keyboard.press('Shift+Tab');
    await hoverOrTap(bodyLink);
    await expectActiveLinkStyle(bodyLink, bodyLinkColor, 'body link on hover or tap');

    async function expectPlainHeadings(body: Locator) {
      const headings = body.locator('h1, h2, h3, h4, h5, h6');
      expect(await headings.locator('a').count()).toBe(0);
      const first = headings.first();
      await hoverOrTap(first);
      await expect(first).not.toHaveCSS('cursor', 'pointer');
      await expect(first).toHaveCSS('text-decoration-line', 'none');
    }

    async function hoverOrTap(link: Locator) {
      if (isMobile) {
        await link.tap();
      } else {
        await link.hover();
      }
    }

    async function expectActiveLinkStyle(link: Locator, normalColor: string, interaction: string) {
      await expectStyle(link, `${interaction} should be underlined`).toHaveCSS('text-decoration-line', 'underline');
      await expectStyle(link, `${interaction} should keep its normal color`).toHaveCSS('color', normalColor);
    }
  });

  // LIVE-ONLY (quota-dependent): the single live happy-path test in this
  // file. Hits the real api.github.com; fails with the honest zh-TW quota
  // message (not an app bug) when the 60/hr unauthenticated quota is spent.
  test('renders the fixture fetched from GitHub main', { tag: '@live' }, async ({ page }) => {
    // Keep the real GitHub request, headers and ref; only relocate the content root.
    await page.route('https://api.github.com/**/contents/content/articles/light-study.mdx?ref=main', (route) =>
      route.continue({ url: route.request().url().replace('/contents/content/', '/contents/tests/fixtures/content/') })
    );
    await page.goto('/preview?slug=light-study&branch=main');
    const article = page.locator('[data-preview-article="light-study"]');
    await expect(article).toBeVisible({ timeout: 60_000 });

    await expect(article.locator('h1')).toHaveText('光線練習：觀察陰影的方向');
    await expect(article.locator('[data-preview-body] h2')).toHaveText(EXPECTED_H2);

    // Same component census as the committed source: 2 Callouts, 1 Figure, no Model3D.
    await expect(article.locator('[data-preview-body] aside[data-type]')).toHaveCount(2);
    await expect(article.locator('[data-preview-body] figure').first()).toBeVisible();
    await expect(article.locator('figure.article-model')).toHaveCount(0);

    await expect(article.locator('img[alt="攝影社成員在戶外觀察拍攝場景"]')).toHaveCount(0);

    // Figure image: generated srcset or honest placeholder, never silent.
    const figureImg = article.locator('[data-preview-body] figure img[alt="不同光線條件下的攝影練習場景"]');
    const figurePlaceholder = article.locator('[data-preview-body] [data-preview-missing-image]');
    await expect(figureImg.or(figurePlaceholder).first()).toBeVisible();

    // Production GFM and plain headings.
    await expect(article.locator('[data-preview-body] table')).toBeVisible();
    await expect(article.locator('[data-preview-body] :is(h1,h2,h3,h4,h5,h6) a')).toHaveCount(0);

    // Noindex + honesty note + preview provenance footer.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('[data-preview-root]')).toContainText('僅顯示已儲存的提交');
    await expect(article).toContainText('main');
  });

  test('invalid publication date leaves the warning and article visible', { tag: '@branch-preview' }, async ({ page }) => {
    await page.route(/\/contents\/content\/articles\//, (route) =>
      route.fulfill({
        contentType: 'text/plain; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: MOBILE_FIXTURE_MDX.replace('2026-09-02', '2026-13-01')
      })
    );
    await page.goto('/preview?slug=invalid-date&branch=main');
    await expect(page.getByRole('note', { name: 'frontmatter 檢查' })).toContainText('2026-13-01');
    await expect(page.getByRole('heading', { name: MOBILE_FIXTURE_H2[0] })).toBeVisible();
    await expect(page.locator('[data-preview-article] header')).not.toContainText('1970');
  });

  test('preview renders article lists and fenced code with readable styles', async ({ page }) => {
    await page.route(/\/contents\/content\/articles\//, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: MOBILE_FIXTURE_MDX
      })
    );
    await page.goto('/preview?slug=preview-mobile-fixture&branch=main');
    const article = page.locator('[data-preview-article="preview-mobile-fixture"]');
    await expect(article).toBeVisible({ timeout: 60_000 });
    await expect(article.locator('h1')).toHaveText('行動版夾具標題');
    const prose = article.locator('[data-preview-body]');
    await expect(prose.locator('h2')).toHaveText(MOBILE_FIXTURE_H2);

    await expect.soft(prose.locator('ul li'), 'unordered list marker').toHaveCSS('list-style-type', 'disc', { timeout: 1_000 });
    await expect.soft(prose.locator('ol li'), 'ordered list marker').toHaveCSS('list-style-type', 'decimal', { timeout: 1_000 });
    const code = prose.locator('pre code');
    await expect(code).toContainText('const iso = 400;');
    const contrast = await code.evaluate((element) => {
      const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number);
      const foreground = channels(getComputedStyle(element).color);
      const background = channels(getComputedStyle(element.closest('pre')!).backgroundColor);
      const alpha = foreground[3] ?? 1;
      const blended = background.map((channel, index) => foreground[index] * alpha + channel * (1 - alpha));
      function luminance(rgb: number[]) {
        const [red, green, blue] = rgb.map((channel) => channel / 255).map((value) =>
          value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        );
        return red * 0.2126 + green * 0.7152 + blue * 0.0722;
      }
      const colors = [luminance(blended), luminance(background)];
      return (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);
    });
    expect(contrast, 'fenced code text contrast').toBeGreaterThanOrEqual(4.5);
  });

  // STUBBED: both `.mdx` and `.md` legs 404, so the honest 404 path is
  // exercised with zero live quota dependency. The stub returns bare 404s —
  // the asserted zh-TW sentences come from the APP under test, so this is
  // not a tautology: a regression in the 404 UI text fails this test.
  test('missing slug shows honest zh-TW 404 state', async ({ page }) => {
    await page.route(/\/contents\/content\/articles\//, (route) =>
      route.fulfill({
        status: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: 'Not Found'
      })
    );
    await page.goto('/preview?slug=no-such-article-zzz&branch=main');
    const alert = page.locator('[data-preview-root] [role="alert"]');
    await expect(alert).toContainText('找不到', { timeout: 60_000 });
    await expect(alert).toContainText('no-such-article-zzz');
    await expect(alert).toContainText('僅顯示已儲存的提交');
  });

  // STUBBED STALL: the contents API never responds, so without the
  // `AbortController` guard (`PREVIEW_GITHUB_TIMEOUT_MS`) this test would
  // hang until the Playwright timeout. It proves the stall surfaces the
  // honest zh-TW timeout state instead. ~30s by design (one timeout budget:
  // the MDX lookup aborts on the first stall without retrying `.md`).
  test('stalled GitHub connection surfaces timeout state instead of hanging', async ({ page }) => {
    await page.route(
      /\/contents\/content\/articles\//,
      () => new Promise<never>(() => {})
    );
    await page.goto('/preview?slug=stalled&branch=main');
    const alert = page.locator('[data-preview-root] [role="alert"]');
    await expect(alert).toContainText('讀取失敗', { timeout: 60_000 });
    await expect(alert).toContainText('逾時');
  });

  test('malformed slug is rejected without a network call', async ({ page }) => {
    const githubRequests: string[] = [];
    await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\//, (route) => {
      githubRequests.push(route.request().url());
      return route.abort();
    });
    await page.goto('/preview?slug=Bad%20Slug!');
    await expect(page.locator('[data-preview-root] [role="alert"]')).toContainText('格式不正確', { timeout: 30_000 });
    expect(githubRequests).toEqual([]);
  });
});

test.describe('preview original fallback (states 2 and 3)', () => {
  const FIXTURE_SLUG = 'preview-original-fixture';
  const FIXTURE_COVER = '/images/generated/articles/light-study/cover.jpg';
  const FIXTURE_FIGURE = '/images/generated/articles/light-study/scene.jpg';
  const FIXTURE_MDX = [
    '---',
    'title: 原圖預覽夾具',
    'description: 夾具描述文字，用於驗證未處理原圖預覽。',
    "date: '2026-09-02'",
    'category: basic',
    "tags: ['夾具']",
    `cover: '${FIXTURE_COVER}'`,
    "coverAlt: '夾具封面替代文字說明'",
    'draft: true',
    "author: '夾具作者'",
    '---',
    '## 夾具章節',
    '',
    `<Figure src="${FIXTURE_FIGURE}" alt="夾具圖片替代文字說明" caption="夾具圖說。" width={800} height={600} />`,
    ''
  ].join('\n');

  async function stubFixtureMdx(page: Page): Promise<void> {
    await page.route(/\/contents\/content\/articles\//, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: FIXTURE_MDX
      })
    );
  }

  async function stubManifestRowRemoved(page: Page): Promise<void> {
    await page.route(/articles\.manifest\.json$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: { 'other/cover.jpg': { widths: [640] } } })
      })
    );
  }

  async function approachOriginal(page: Page, src: string) {
    await page.locator([
      `[data-preview-original-loading="${src}"]`,
      `[data-preview-original-badge="${src}"]`,
      `[data-preview-missing-image="${src}"]`
    ].join(', ')).evaluate((element) => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
  }

  test('preview starts with the article body instead of a cover hero', { tag: '@branch-preview' }, async ({ page }) => {
    await stubFixtureMdx(page);
    await page.route(/articles\.manifest\.json$/, (route) =>
      route.fulfill({
        json: {
          items: {
            'light-study/cover.jpg': { widths: [640] },
            [FIXTURE_FIGURE.replace('/images/generated/articles/', '')]: { widths: [640] }
          }
        }
      })
    );
    await page.goto(`/preview?slug=${FIXTURE_SLUG}&branch=main`);
    await expect(page.locator('[data-preview-body] figure')).toBeVisible();
    await expect(page.locator('[data-preview-article] header + [data-preview-body]')).toHaveCount(1);
  });

  test('manifest row missing → versioned original img + badge, no placeholder', async ({ page }) => {
    await stubFixtureMdx(page);
    await stubManifestRowRemoved(page);
    // Versioned originals resolve on the same branch (contents API primary).
    await page.route(/\/contents\/assets\/articles\//, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        // The stub replaces the real API response, so it must restore the
        // permissive CORS header the browser chain depends on.
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: Buffer.from(STUB_PNG_B64, 'base64')
      })
    );
    await page.goto(`/preview?slug=${FIXTURE_SLUG}&branch=main`);
    const article = page.locator(`[data-preview-article="${FIXTURE_SLUG}"]`);
    await expect(article).toBeVisible({ timeout: 60_000 });
    await expect(article.locator('h1')).toHaveText('原圖預覽夾具');
    await approachOriginal(page, FIXTURE_FIGURE);

    const originalImgs = article.locator('img[src^="blob:"]');
    await expect(article.locator('img[alt="夾具圖片替代文字說明"][src^="blob:"]')).toBeVisible({ timeout: 60_000 });
    await expect(article.locator('[data-preview-original-badge]')).toHaveCount(1);
    await expect(article.locator('figure [data-preview-original-badge]')).toContainText('尚未產生響應式衍生檔');
    // …and no dashed placeholder anywhere on the page.
    await expect(article.locator('[data-preview-missing-image]')).toHaveCount(0);
    // Single source by definition: original imgs carry no srcset.
    for (const img of await originalImgs.all()) {
      await expect(img).not.toHaveAttribute('srcset', /.+/);
    }
  });

  test('original also missing → honest placeholder stays, still no silent gap', async ({ page }) => {
    await stubFixtureMdx(page);
    await stubManifestRowRemoved(page);
    // Both legs of the original chain fail: contents API 404s, raw aborts.
    await page.route(/\/contents\/assets\/articles\//, (route) =>
      route.fulfill({
        status: 404,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: 'Not Found'
      })
    );
    await page.route(/raw\.githubusercontent\.com/, (route) => route.abort('failed'));
    await page.goto(`/preview?slug=${FIXTURE_SLUG}&branch=main`);
    const article = page.locator(`[data-preview-article="${FIXTURE_SLUG}"]`);
    await expect(article).toBeVisible({ timeout: 60_000 });
    await approachOriginal(page, FIXTURE_FIGURE);

    const placeholders = article.locator('[data-preview-missing-image]');
    await expect(placeholders).toHaveCount(1, { timeout: 60_000 });
    await expect(article.locator('figure [data-preview-missing-image]')).toContainText('圖片衍生檔尚未產生');
    await expect(article.locator('[data-preview-original-badge]')).toHaveCount(0);
  });
});
