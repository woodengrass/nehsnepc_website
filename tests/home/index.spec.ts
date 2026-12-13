import { expect, test } from '@playwright/test';

test('the mobile home wordmark and index use the live English-only labels', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'NEHS NEPC', exact: true })).toBeVisible();
  const index = page.getByRole('navigation', { name: '網站主要內容' });
  for (const [name, href] of [
    ['01 About', '/about'],
    ['02 Tutorial', '/tutorial'],
    ['03 Tools', '/tools'],
    ['04 Contact', '/contact']
  ] as const) {
    const link = index.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', href);
  }
});

test('the home wordmark and index fit at twice the default text size', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const session = await page.context().newCDPSession(page);
  await session.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('html')).toHaveCSS('font-size', '32px');

  const main = page.getByRole('main');
  expect(await main.evaluate((element) => element.scrollWidth)).toBe(375);
  const index = page.getByRole('navigation', { name: '網站主要內容' });
  for (const locator of [main.getByRole('heading', { level: 1 }), index.getByRole('link')]) {
    for (const item of await locator.all()) {
      const outsideViewport = await item.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return Array.from(range.getClientRects()).some(
          (rect) => rect.width > 0 && (rect.left < 0 || rect.right > document.documentElement.clientWidth)
        );
      });
      expect(outsideViewport, await item.innerText()).toBe(false);
    }
  }
});
