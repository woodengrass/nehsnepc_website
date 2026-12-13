import { expect, test, type Locator } from '@playwright/test';

async function commit(field: Locator, value: string) {
  await field.fill(value);
  await field.press('Enter');
}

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

test('holding a target preserves the request even when every camera setting is locked', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  for (const name of ['ISO鎖定', '快門鎖定', '光圈鎖定']) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }
  const target = page.locator('#targetEv');
  await target.press('End');
  await page.locator('#lockEv').check();
  await expect(page.locator('#targetEvLabel')).toHaveText('+10.0 EV');
  await expect(page.locator('#errorReading')).toHaveText('0.0 EV');
  await expect(page.getByRole('status').filter({ hasText: '差' })).toContainText('10.0 EV');
});

test('a long exposure stays in sync with the target slider and step buttons', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  await commit(page.getByRole('textbox', { name: '長曝秒數' }), '30');
  const target = page.locator('#targetEv');
  await expect(target).toHaveValue('11.9');
  await target.press('ArrowLeft');
  await expect(page.locator('#targetEvLabel')).toHaveText('+11.8 EV');
  await page.getByRole('button', { name: '增加 0.1 EV' }).click();
  await expect(target).toHaveValue('11.9');

  await commit(page.getByRole('textbox', { name: '長曝秒數' }), '30');
  await page.getByRole('button', { name: '設目前為基準' }).click();
  await page.locator('#lockEv').check();
  await commit(page.getByRole('textbox', { name: '直接輸入ISO' }), '200');
  await expect(page.getByRole('textbox', { name: '長曝秒數' })).toHaveValue('15');
  await expect(page.locator('#errorReading')).toHaveText('0.0 EV');
});

test('changing ISO in estimate mode keeps the custom flash baseline in sync', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  const iso = page.getByRole('textbox', { name: '直接輸入ISO' });
  await commit(iso, '400');
  await page.locator('#addFlash').click();
  await page.getByRole('button', { name: '功率估算' }).click();
  await commit(iso, '1600');
  await page.getByRole('button', { name: '自訂基準' }).click();
  await expect(page.getByRole('status').filter({ hasText: '目前基準' })).toContainText('1/16');
});

test('flash estimates show both power limits and ignore empty inputs', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  await page.locator('#addFlash').click();
  await page.getByRole('button', { name: '功率估算' }).click();
  const gn = page.getByRole('spinbutton', { name: /GN 值/ });
  const distance = page.getByRole('spinbutton', { name: /距離公尺/ });
  await commit(gn, '28');
  await commit(distance, '10');
  await expect(page.getByText(/全功率.*2\.0 EV/)).toBeVisible();
  await commit(gn, '');
  await commit(distance, '');
  await expect(gn).toHaveValue('28');
  await expect(distance).toHaveValue('10');
  await commit(gn, '56');
  await commit(distance, '0.25');
  await expect(page.getByText(/最低功率.*1\.6 EV/)).toBeVisible();
});

test('camera and accessory ranges expose photographic values and modes expose selection', async ({ page }) => {
  await page.goto('/tools/exposure-calculator');
  await expect(page.getByRole('slider', { name: 'ISO' })).toHaveAttribute('aria-valuetext', 'ISO 100');
  await expect(page.getByRole('slider', { name: '快門' })).toHaveAttribute('aria-valuetext', '1/125');
  await expect(page.getByRole('slider', { name: '光圈' })).toHaveAttribute('aria-valuetext', 'f/5.6');
  await page.getByRole('button', { name: '新增 ND 濾鏡' }).click();
  await expect(page.getByRole('slider', { name: 'ND 濾鏡減光檔數' })).toHaveAttribute('aria-valuetext', 'ND2，1 EV');
  await page.getByRole('button', { name: '新增閃燈' }).click();
  const flash = page.getByRole('slider', { name: '閃燈 1亮度' });
  await flash.press('End');
  await expect(flash).toHaveAttribute('aria-valuetext', '1/1');
  await expect(page.getByRole('button', { name: '自訂基準' })).toHaveAttribute('aria-pressed', 'true');
});
