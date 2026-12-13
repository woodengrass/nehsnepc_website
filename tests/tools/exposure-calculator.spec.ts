import { expect, test } from '@playwright/test';

test('open the calculator from the tools catalogue and preserve exposure on unedited blur', async ({ page }) => {
  await page.goto('/tools');
  const calculator = page.getByRole('link', { name: '曝光計算器' });
  await expect(calculator.getByRole('heading', { name: '曝光計算器' })).toBeInViewport({ ratio: 1 });
  await expect(calculator).toHaveAccessibleDescription(/試算曝光值與等效曝光組合/);
  await expect(calculator.getByText('開啟', { exact: false })).toBeInViewport({ ratio: 1 });
  await expect(calculator).toHaveAttribute('href', '/tools/exposure-calculator');
  await calculator.click();
  await expect(page).toHaveURL('/tools/exposure-calculator');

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
