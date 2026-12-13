import { expect, test } from '@playwright/test';

test('all article categories fit inside the filter bar at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/tutorial');

  const filters = page.getByRole('navigation', { name: '文章分類' });
  await expect(filters.getByRole('link', { name: '社團動態' })).toBeVisible();
  await expect.poll(() => filters.evaluate((nav) => nav.scrollWidth - nav.clientWidth)).toBe(0);
});

test('filter labels retain the live typography, active colors, and hover states', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tutorial');

  const filters = page.getByRole('navigation', { name: '文章分類' });
  const all = filters.getByRole('link', { name: 'ALL' });
  const basic = filters.getByRole('link', { name: '基礎攝影' });
  const appearance = expect.configure({ soft: true, timeout: 1000 });

  for (const label of await filters.getByRole('link').all()) {
    await appearance(label).toHaveCSS('font-size', '10.24px');
    await appearance(label).toHaveCSS('line-height', '15.36px');
  }
  await expect(all).toHaveAttribute('aria-current', 'page');
  await appearance(all).toHaveCSS('color', 'rgb(10, 10, 10)');

  await basic.hover();
  await appearance(basic).toHaveCSS('color', 'rgb(10, 10, 10)');
  await appearance(basic).toHaveCSS('background-color', 'rgb(30, 77, 122)');
  await basic.click();
  await expect(page).toHaveURL('/tutorial/category/basic');

  await all.hover();
  await expect(basic).toHaveAttribute('aria-current', 'page');
  await appearance(basic).toHaveCSS('color', 'rgba(10, 10, 10, 0.58)');
  await appearance(all).toHaveCSS('color', 'rgba(10, 10, 10, 0.58)');
  await appearance(all).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('the featured category card has a wider cover and larger title than regular cards', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/tutorial/category/basic');

  const featured = page.getByRole('article').filter({ has: page.getByRole('heading', { name: '曝光與亮度控制01' }) });
  const regular = page.getByRole('article').filter({ has: page.getByRole('heading', { name: '格式範例文章' }) });
  const cover = featured.getByText('NEPC', { exact: true });
  await expect.poll(() => cover.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width / height;
  })).toBeCloseTo(2);

  const featuredTitle = await featured.getByRole('heading').evaluate((heading) => getComputedStyle(heading).fontSize);
  const regularTitle = await regular.getByRole('heading').evaluate((heading) => getComputedStyle(heading).fontSize);
  expect(parseFloat(featuredTitle)).toBeGreaterThan(parseFloat(regularTitle));
});
