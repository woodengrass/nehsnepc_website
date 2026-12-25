import { devices, expect, test, type Page } from '@playwright/test';
import { localHunt } from '../../scripts/local_hunt';

const route = '/tools/photo-hunt';
const car = 'public/images/generated/hero-640.webp';
const plane = 'public/images/generated/about-satellite-03-640.webp';

async function capture(page: Page, name: string) {
  if (!process.env.HUNT_EVIDENCE) return;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: `.agent/evidence/photo-hunt/${name}.png`, fullPage: true });
}

test('officers and members play a whole photo hunt on separate phones', async ({ browser, page, baseURL }) => {
  const local = await localHunt(baseURL!, 8788);
  const officer = page;
  const phones: Page[] = [];
  const open = async (controlClock = false) => {
    const phone = await browser.newPage({ ...devices['Pixel 5'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    phones.push(phone);
    if (controlClock) await phone.clock.install();
    await phone.goto(route);
    return phone;
  };
  const join = async (name: string) => {
    const phone = await open();
    await phone.getByLabel('暱稱').fill(name);
    await phone.getByLabel('活動密碼').fill(local.password);
    await phone.getByRole('button', { name: '加入活動' }).click();
    await expect(phone.getByLabel('我的個人代碼')).toBeVisible();
    return phone;
  };
  const upload = async (phone: Page, area: string, file: string, result: string, evidence?: string) => {
    const target = phone.getByRole('article', { name: new RegExp(area) });
    await target.getByLabel('拍照或選擇照片').setInputFiles(file);
    const submitted = phone.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/attempts/'));
    await target.getByRole('button', { name: '上傳比對' }).click();
    expect((await submitted).status()).toBe(200);
    await expect(target.getByRole('status')).toHaveText(result);
    if (evidence) await capture(phone, evidence);
    return Date.now();
  };
  try {
    await officer.goto('/tools');
    await officer.getByRole('link', { name: '拍目標物' }).click();
    await expect(officer.getByLabel('活動密碼')).toBeVisible();
    await capture(officer, 'join');
    await officer.getByRole('button', { name: '幹部登入' }).click();
    await officer.getByLabel('幹部密碼').fill(local.admin);
    await officer.getByRole('button', { name: '進入管理' }).click();
    const taipei = (hours: number) => new Date(Date.now() + (8 + hours) * 3600000).toISOString().slice(0, 16);
    await officer.getByLabel('開始時間').fill(taipei(-1));
    await officer.getByLabel('結束時間').fill(taipei(3));
    await officer.getByRole('button', { name: '儲存時間' }).click();
    for (const [area, file] of [['校門周邊', car], ['操場上空', plane]]) {
      await officer.getByLabel('搜尋範圍').fill(area);
      await officer.getByLabel('選擇目標照片').setInputFiles(file);
      await officer.getByRole('button', { name: '新增目標' }).click();
      await expect(officer.getByText(area, { exact: true })).toBeVisible();
    }
    await capture(officer, 'setup');
    const a = await join('阿光');
    const b = await join('小晴');
    const code = await a.getByLabel('我的個人代碼').innerText();
    await expect(a.getByRole('img', { name: '目標：校門周邊' })).toHaveJSProperty('complete', true);
    await expect.poll(() => a.getByRole('img', { name: '目標：校門周邊' }).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(640);
    await upload(a, '校門周邊', car, '答對了 · 角度 72.5 分', 'right');
    let last = await upload(b, '操場上空', plane, '東西對了，角度再調整 · 角度 49.9 分', 'low-score');
    await upload(b, '校門周邊', plane, '不是這個 · 角度 0 分', 'wrong');
    await upload(a, '操場上空', car, '等幹部確認', 'pending');

    const improving = b.getByRole('article', { name: /操場上空/ });
    await improving.getByLabel('拍照或選擇照片').setInputFiles(plane);
    await improving.getByRole('button', { name: '上傳比對' }).click();
    await expect(improving.getByRole('alert')).toHaveText('這張照片已上傳過，未扣除次數。');
    await expect(improving.getByText('本題剩餘 4 次上傳')).toBeVisible();
    await capture(b, 'duplicate');

    for (const [name, result, evidence] of [
      ['about-satellite-02-640.webp', '答對了 · 角度 86.2 分', 'higher-score'],
      ['about-satellite-03-640.avif', '等幹部確認', undefined],
      ['hero-640.avif', '等幹部確認', undefined],
      ['hero-1280.webp', '等幹部確認', undefined],
    ] as const) {
      await expect.poll(Date.now).toBeGreaterThanOrEqual(last + 3000);
      last = await upload(b, '操場上空', `public/images/generated/${name}`, result, evidence);
    }
    await expect(improving.getByText('本題最高角度分數：86.2 分')).toBeVisible();
    await expect(improving.getByText('本題剩餘 0 次上傳')).toBeVisible();
    await expect(improving.getByRole('button', { name: '上傳比對' })).toHaveCount(0);
    await capture(b, 'five-tries');
    await a.reload();
    await expect(a.getByLabel('我的個人代碼')).toHaveText(code);
    await capture(a, 'member');
    const restored = await open(true);
    await restored.getByRole('button', { name: '找回進度' }).click();
    await restored.getByLabel('個人代碼').fill(code);
    await restored.getByRole('button', { name: '恢復登入' }).click();
    await expect(restored.getByRole('status').filter({ hasText: '等幹部確認' })).toBeVisible();
    const leader = restored.getByRole('listitem').filter({ hasText: '阿光' });
    await restored.getByText('排行榜', { exact: false }).first().click();
    await expect(leader).toContainText('72.5 分');
    await capture(restored, 'restored');
    await officer.getByRole('button', { name: '更新進度' }).click();
    await officer.getByText(/阿光/).first().click();
    const review = officer.getByRole('article', { name: /等幹部確認/ });
    await capture(officer, 'officer');
    await review.getByLabel('判定結果').selectOption('right');
    await review.getByLabel('角度分數').fill('70');
    await review.getByRole('button', { name: '儲存判定' }).click();
    await expect(review).toHaveCount(0);
    await expect(officer.getByText(/阿光.*142.5 分/)).toBeVisible();
    await capture(officer, 'officer-corrected');
    await restored.bringToFront();
    await restored.clock.runFor(28_000);
    await expect(leader).toContainText('142.5 分', { timeout: 20000 });
    await expect(restored.getByRole('status').filter({ hasText: '答對了' })).toHaveCount(2);
    await capture(restored, 'corrected');
    await restored.getByText('我的紀錄', { exact: false }).last().click();
    await expect(restored.getByRole('img', { name: '我上傳的照片' })).toBeVisible();
    await capture(restored, 'history');
    await officer.getByText(/小晴/).first().click();
    officer.once('dialog', dialog => dialog.accept());
    await officer.getByRole('button', { name: '刪除小晴' }).click();
    await expect(officer.getByText(/小晴/)).toHaveCount(0);
    await b.reload();
    await expect(b.getByRole('button', { name: '加入活動' })).toBeVisible();
    await capture(officer, 'removed');

    await officer.getByText('目標照片 · 2', { exact: true }).click();
    await officer.getByLabel('搜尋範圍').fill('尚未作答的目標');
    await officer.getByLabel('選擇目標照片').setInputFiles(car);
    await officer.getByRole('button', { name: '新增目標' }).click();
    await expect(officer.getByText('目標照片 · 3', { exact: true })).toBeVisible();
    await capture(officer, 'target-delete-before');
    await officer.getByRole('button', { name: '刪除目標：尚未作答的目標' }).click();
    await expect(officer.getByText('目標照片 · 2', { exact: true })).toBeVisible();
    await capture(officer, 'target-delete-unanswered');

    const confirmation = officer.waitForEvent('dialog');
    const deleting = officer.getByRole('button', { name: '刪除目標：操場上空' }).click();
    const dialog = await confirmation;
    expect(dialog.message()).toContain('1 筆作答紀錄');
    await dialog.accept();
    await deleting;
    await expect(officer.getByText('目標照片 · 1', { exact: true })).toBeVisible();
    await expect(officer.getByText(/阿光.*1 \/ 1/)).toBeVisible();
    await capture(officer, 'target-delete-answered');
    await restored.bringToFront();
    await restored.clock.runFor(28_000);
    await expect(restored.getByText('已完成 1 / 1')).toBeVisible();
    await expect(restored.getByRole('article', { name: /操場上空/ })).toHaveCount(0);
    await capture(restored, 'target-delete-member');

    const logoutFailures = [];
    for (const [phone, role, privateContent] of [
      [restored, 'member', restored.locator('[aria-label="我的個人代碼"], img, article')],
      [officer, 'officer', officer.locator('img, article').or(officer.getByRole('heading', { name: /參加名單/ }))],
    ] as const) {
      const intercepted = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      let calls = 0;
      await phone.route('**/state', async interceptedRoute => {
        if (++calls === 1) {
          const oldState = await interceptedRoute.fetch();
          intercepted.resolve();
          await release.promise;
          await interceptedRoute.fulfill({ response: oldState });
        } else {
          await interceptedRoute.abort();
        }
      });
      await phone.getByRole('button', { name: '更新進度' }).click();
      await intercepted.promise;
      await phone.getByRole('button', { name: '登出' }).click();
      await expect(phone.getByRole('alert').filter({ hasText: '連線中斷' })).toBeVisible();
      await capture(phone, `logout-${role}-offline`);
      logoutFailures.push([role, 'offline', await privateContent.count()]);
      const stale = phone.waitForResponse(response => response.url().endsWith('/state') && response.ok());
      release.resolve();
      await (await stale).finished();
      await phone.unrouteAll({ behavior: 'wait' });
      await capture(phone, `logout-${role}-stale`);
      logoutFailures.push([role, 'late state', await privateContent.count()]);
      await phone.getByRole('button', { name: '更新進度' }).click();
      await expect(phone.getByRole('button', { name: '加入活動' })).toBeVisible();
      logoutFailures.push([role, 'logout button after recovery', await phone.getByRole('button', { name: '登出' }).count()]);
    }
    expect(logoutFailures).toEqual([
      ['member', 'offline', 0], ['member', 'late state', 0], ['member', 'logout button after recovery', 0],
      ['officer', 'offline', 0], ['officer', 'late state', 0], ['officer', 'logout button after recovery', 0],
    ]);
  } finally {
    await Promise.all(phones.map(phone => phone.close()));
    await local.runtime.dispose();
  }
});
