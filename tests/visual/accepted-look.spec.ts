import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fontHosts = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const fontArchive = fileURLToPath(new URL('./fonts/noto-serif-tc.har.zip', import.meta.url));

test.beforeEach(async ({ page }) => {
  // Replay Google's original stylesheet and all its Unicode subsets.
  await page.routeFromHAR(fontArchive, { url: fontHosts });
  await page.route('https://ipwho.is/', (route) => route.fulfill({
    json: { success: true, latitude: 24.78, longitude: 121 },
    headers: { 'Access-Control-Allow-Origin': '*' }
  }));
});

async function capture(page: Page, name: string, fullPage = true) {
  await page.mouse.move(0, 0);
  await page.evaluate(async (full) => {
    // Chromium does not necessarily request off-screen lazy photos before a
    // full-page screenshot. Eager loading keeps their layout and source sets.
    const images = [...document.images].filter((image) => {
      const bounds = image.getBoundingClientRect();
      return bounds.width > 0 && bounds.height > 0 && (full || (bounds.top < innerHeight && bounds.bottom > 0));
    });
    if (full) for (const image of images) image.loading = 'eager';
    await Promise.all(images.map((image) => image.decode()));
    await document.fonts.ready;
  }, fullPage);
  for (const request of await page.requests()) {
    if (fontHosts.test(request.url())) {
      expect(request.failure(), `Font fixture request: ${request.url()}`).toBeNull();
    }
  }
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage });
}

const pages = [
  { name: 'home', route: '/' },
  { name: 'contact', route: '/contact' },
  { name: 'tutorial', route: '/tutorial' },
  { name: 'tutorial_basic_category', route: '/tutorial/category/basic' },
  { name: 'tools', route: '/tools' },
  { name: 'exposure_calculator', route: '/tools/exposure-calculator' },
  { name: 'licensing', route: '/licensing' },
  { name: 'admin_gateway', route: '/admin' },
  { name: 'preview', route: '/preview' },
  { name: 'missing_page_404', route: '/missing-visual-reference', status: 404 }
];

for (const { name, route, status = 200 } of pages) {
  test(`${name} accepted look`, async ({ page }, { project }) => {
    expect((await page.goto(route))?.status()).toBe(status);
    await capture(page, `${name}_${project.name}_accepted_look`);
  });
}

test('About viewfinder accepted look', async ({ page, isMobile }, { project }) => {
  await page.goto('/about');
  await expect(page.locator('body')).toHaveClass(/\bis-focus-locked\b/);
  if (!isMobile) await expect(page.locator('.obscura-coordinate-top')).toHaveText('24.78 N / 121.00 E');
  await expect.poll(() => page.locator('#microprismCanvas').evaluate((canvas: HTMLCanvasElement) => canvas.width))
    .toBeGreaterThan(0);
  await capture(page, `about_viewfinder_${project.name}_accepted_look`, false);
});

test('About reduced-motion story and exit accepted look', async ({ page }, { project }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/about');
  await capture(page, `about_reduced_motion_story_${project.name}_accepted_look`);
});

test('About after the archive exit settles', async ({ page }, { project }) => {
  await page.goto('/about');
  await expect(page.locator('body')).toHaveClass(/\bis-focus-locked\b/);
  await page.mouse.wheel(0, 2000);
  await expect(page.locator('.obscura')).toHaveClass(/\bis-archive-3d\b/);
  await page.keyboard.press('End');
  await expect(page.locator('.obscura-afterword')).toHaveClass(/\bis-exit-settled\b/);
  await capture(page, `about_settled_archive_exit_${project.name}_accepted_look`, false);
});

test('open menu accepted look', async ({ page }, { project }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '開啟選單' }).click();
  const dialog = page.getByRole('dialog', { name: '網站導覽' });
  await expect(dialog.getByRole('navigation')).toBeVisible();
  await capture(page, `open_menu_${project.name}_accepted_look`, false);
});

for (const channel of ['contact', 'social'] as const) {
  test(`Contact expanded ${channel} channel accepted look`, async ({ page }, { project }) => {
    await page.goto('/contact');
    const trigger = page.locator(`button[aria-controls="acc-${channel}-body"]`);
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await capture(page, `contact_expanded_${channel}_${project.name}_accepted_look`);
  });
}
