import { expect, test } from '@playwright/test';

// Production smoke for the /admin gateway: proves the SERVED production HTML
// discloses the supported publishing workflow (branch selector, save-vs-
// release, public-draft visibility, static links, rollback, slug-rename,
// concurrency) and does NOT claim unsupported deployment-state/commit-SHA/
// post-save-messaging UI. Phase-independent: runs against any production
// build via playwright.production.config.ts (fixed-port `next start`).
test('admin gateway discloses the supported publishing workflow', async ({ page }) => {
  const response = await page.goto('/admin');
  expect(response?.status()).toBe(200);
  const body = await page.content();

  const procedure = page.getByRole('region', { name: '流程：從儲存到發佈' });
  await expect(procedure.getByRole('listitem')).toHaveText([
    /只輸入 amy.*自動加上 preview\/.*preview\/amy/,
    /保持「草稿」開啟.*Create/,
    /前往預覽頁.*檢查/,
    /同一個分支.*關閉「草稿」.*Save/,
    /Pull Request.*main.*Project checks.*Vercel/,
    /Squash and merge/,
    /正式部署.*確認/
  ]);
  await expect(procedure.getByRole('link', { name: '前往預覽頁' })).toHaveAttribute('href', '/preview');

  const warning = page.getByRole('complementary', { name: '編輯前提醒' });
  await expect(warning).toContainText('人人可在 GitHub');
  await expect(warning).toContainText('儲存不等於發佈');
  await expect(warning).toContainText('確認目前是自己的');

  const vercel = page.getByRole('link', { name: 'Vercel 儀表板' });
  await expect(vercel).toHaveAttribute('href', 'https://vercel.com/dashboard');
  const repoHref = await page.getByRole('link', { name: 'GitHub 儲存庫' }).getAttribute('href');
  expect(repoHref).toBe('https://github.com/woodengrass/nehsnepc_website');

  // Rollback guidance (Git revert / previous Vercel deployment).
  expect(body).toContain('回退');
  expect(body).toContain('revert');

  // Slug rename is delete-plus-create with no redirect.
  expect(body).toContain('slug');
  expect(body).toContain('404');

  // Concurrency/conflict note.
  expect(body).toContain('同時編輯');

  // Unsupported surfaces must NOT be claimed or implemented.
  expect(body).not.toContain('Deploy Hook');
  expect(body).not.toContain('deploy hook');
  expect(body).not.toContain('commit SHA');
  expect(body).not.toContain('commitSHA');
});
