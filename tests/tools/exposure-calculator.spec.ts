import { expect, test } from '@playwright/test';

test('leaving an unedited aperture field preserves exposure', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  const aperture = page.getByRole('textbox', { name: '直接輸入光圈' });
  const target = page.locator('#targetEvLabel');
  const ambient = page.locator('#errorReading');

  await aperture.fill('10.4');
  await aperture.press('Enter');
  await expect(aperture).toHaveValue('10');
  await expect(target).toHaveText('-1.8 EV');

  await aperture.click();
  await expect(aperture).toBeFocused();
  await aperture.press('Tab');
  await expect(aperture).not.toBeFocused();
  await expect(target).toHaveText('-1.8 EV');
  await expect(ambient).toHaveText('-1.8 EV');
});
