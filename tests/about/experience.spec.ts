import { expect, test, type Page } from '@playwright/test';

async function openCamera(page: Page) {
  await page.goto('/about', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toHaveClass(/\bis-focus-locked\b/);
}

async function focusCamera(page: Page) {
  await page.mouse.wheel(0, 2000);
  await expect(page.locator('body')).not.toHaveClass(/\bis-focus-locked\b/);
}

test('completing focus clears the viewfinder text while preserving the page heading for assistive technology', async ({ page }) => {
  await openCamera(page);
  const intro = page.locator('.obscura-intro');
  await expect(intro).toHaveCSS('opacity', '1');
  await focusCamera(page);
  await expect(intro).toHaveCSS('opacity', '0');
  await expect(page.getByRole('heading', { level: 1, name: '關於我們' })).toBeAttached();
});

test('the server-rendered story scrolls past the hero and its exit link can be clicked without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/about`);
    const hero = page.locator('.obscura-camera');
    const first = page.getByRole('heading', { level: 2, name: /讓攝影/ });
    await first.scrollIntoViewIfNeeded();
    await expect(first).toBeInViewport({ ratio: 1 });
    await expect(hero).not.toBeInViewport({ ratio: 0.1 });
    const second = page.getByRole('heading', { level: 2, name: /少一點/ });
    await second.scrollIntoViewIfNeeded();
    await expect(second).toBeInViewport({ ratio: 1 });
    await page.getByRole('link', { name: 'TRY OUR TOOLS' }).click();
    await expect(page).toHaveURL(/\/tools$/);
  } finally {
    await context.close();
  }
});

test('the projected afterword reaches its natural size before handing off on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openCamera(page);
  await focusCamera(page);
  await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
  const paper = page.locator('.obscura-afterword');
  const end = await paper.evaluate((element) => {
    const top = element.getBoundingClientRect().top + scrollY;
    window.scrollTo({ top: top - 10, behavior: 'instant' });
    return top;
  });
  await expect(paper).toHaveClass(/\bis-projecting\b/);
  await expect.poll(() => paper.evaluate((element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    return Math.max(Math.abs(rect.top), Math.abs(rect.height - element.offsetHeight));
  })).toBeLessThan(1);
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), Math.ceil(end));
  await expect(paper).toHaveClass(/\bis-exit-settled\b/);
  expect(Math.abs(await paper.evaluate((element) => element.getBoundingClientRect().top))).toBeLessThan(1);
});

test('tabbing into the projected afterword reveals the first link on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openCamera(page);
  await focusCamera(page);
  await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '開啟選單' })).toBeFocused();
  const paper = page.locator('.obscura-afterword');
  await paper.evaluate((element) => {
    window.scrollTo({ top: element.getBoundingClientRect().top + scrollY - 10, behavior: 'instant' });
  });
  await expect(paper).toHaveClass(/\bis-projection-interactive\b/);
  await page.keyboard.press('Tab');
  const follow = page.getByRole('link', { name: 'FOLLOW US' });
  await expect(follow).toBeFocused();
  await expect(follow).toBeInViewport({ ratio: 1 });
});

for (const viewport of [{ width: 320, height: 568 }, { width: 812, height: 375 }]) {
  test(`the animated exit links are reachable at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openCamera(page);
    await focusCamera(page);
    await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
    await page.keyboard.press('End');
    const tools = page.getByRole('link', { name: 'TRY OUR TOOLS' });
    const follow = page.getByRole('link', { name: 'FOLLOW US' });
    await expect(tools).toBeInViewport({ ratio: 1 });
    await follow.click({ trial: true });
    await tools.click();
    await expect(page).toHaveURL(/\/tools$/);
  });
}

test('Space opens the focused navigation button and focus input leaves the open menu alone', async ({ page }) => {
  await openCamera(page);
  const menu = page.getByRole('button', { name: '開啟選單' });
  const reading = await page.locator('#focusReading').textContent();
  await page.keyboard.press('Tab');
  await expect.soft(menu).toBeFocused({ timeout: 1000 });
  await menu.press('Space');
  const navigation = page.getByRole('navigation', { name: '網站主要導覽', exact: true });
  await expect(navigation).toBeVisible();
  await page.keyboard.press('PageDown');
  await page.mouse.wheel(0, 2000);
  await expect(navigation).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/\bis-focus-locked\b/);
  await expect(page.locator('#focusReading')).toHaveText(reading ?? '');
});

test('a slow exit logo does not hold the stations or exit behind a loading state', async ({ page }) => {
  const logo = Promise.withResolvers<void>();
  await page.route('**/logo-384.*', async (route) => {
    await logo.promise;
    await route.continue();
  });
  try {
    await openCamera(page);
    await focusCamera(page);
    await expect(page.getByRole('heading', { level: 2, name: /讓攝影/ })).toBeAttached();
    await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
    await page.keyboard.press('End');
    await page.getByRole('link', { name: 'TRY OUR TOOLS' }).click({ trial: true });
  } finally {
    logo.resolve();
  }
});

test('WebGL loss with a satellite still loading returns to the first station without throwing', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const satellite = Promise.withResolvers<void>();
  const requested = Promise.withResolvers<void>();
  await page.route('**/about-satellite-02-640.*', async (route) => {
    requested.resolve();
    await satellite.promise;
    await route.abort();
  });
  try {
    await openCamera(page);
    await focusCamera(page);
    await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
    await requested.promise;
    await page.evaluate(() => window.scrollTo({ top: innerHeight * (1 + 5.4 * 0.325), behavior: 'instant' }));
    await expect(page.locator('.obscura')).toHaveClass(/\bis-in-story\b/);
    await page.locator('#archiveCanvas').evaluate((canvas: HTMLCanvasElement) => {
      const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if (!extension) throw new Error('WEBGL_lose_context is unavailable');
      extension.loseContext();
    });
    await expect(page.locator('.obscura')).not.toHaveClass(/\bis-archive-3d\b/);
    await expect(page.getByRole('heading', { level: 2, name: /讓攝影/ })).toBeInViewport();
    const failed = page.waitForEvent('requestfailed', {
      predicate: (request) => request.url().includes('about-satellite-02-640')
    });
    satellite.resolve();
    await failed;
    expect(errors).toEqual([]);
  } finally {
    satellite.resolve();
  }
});
