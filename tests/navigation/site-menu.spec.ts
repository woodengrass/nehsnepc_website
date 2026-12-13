import { expect, test } from '@playwright/test';

test('the menu stays reachable while reading and shows English destinations only', async ({ page }) => {
  await page.goto('/licensing');
  const open = page.getByRole('button', { name: '開啟選單' });
  await page.keyboard.press('End');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(open).toBeInViewport({ ratio: 1 });

  await open.click();
  const links = page.getByRole('dialog', { name: '網站導覽' }).getByRole('link');
  await expect(links).toHaveText(['Home', 'About', 'Tutorial', 'Tools', 'Contact']);
});

test('the open menu prevents wheel scrolling of the page', async ({ page }) => {
  await page.goto('/licensing');
  const open = page.getByRole('button', { name: '開啟選單' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: '網站導覽' });
  await expect(dialog.getByRole('navigation', { name: '網站主要導覽' })).toBeVisible();

  const position = () => page.evaluate(() => window.scrollY);
  const before = await position();
  await page.mouse.move(100, 150);
  await page.mouse.wheel(0, 500);
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  ));
  expect(await position()).toBe(before);

  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await page.mouse.wheel(0, 500);
  await expect.poll(position).toBeGreaterThan(before);
});

test('keyboard focus reaches both ends of the menu on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/licensing');
  await page.getByRole('button', { name: '開啟選單' }).click();

  const home = page.getByRole('link', { name: /Home/ });
  await expect(home).toBeFocused();
  await expect(home).toBeInViewport({ ratio: 1 });
  for (let index = 0; index < 4; index += 1) await page.keyboard.press('Tab');

  const contact = page.getByRole('link', { name: /Contact/ });
  await expect(contact).toBeFocused();
  await expect(contact).toBeInViewport({ ratio: 1 });
});
