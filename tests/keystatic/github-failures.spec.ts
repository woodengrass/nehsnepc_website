import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

import { parseArticleFrontmatter } from '../../lib/article-frontmatter';

// Runs under playwright.local.config.ts (fixed-port loopback admin:dev).
// A rejected local save is injected with page.route; GitHub is never contacted.

const ROOT = process.cwd();

test.describe('local editor session and save behavior', () => {
  test('session negative: cookieless context loads the editor with no OAuth round-trip', async ({ browser }) => {
    // Fresh context: zero cookies, zero storage — no session of any kind.
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      const response = await page.goto('/keystatic', { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      // Local loopback mode needs no GitHub OAuth: the collection renders
      // without redirecting to github.com or an auth callback.
      await expect(page.getByText('Articles', { exact: false }).first()).toBeVisible({ timeout: 90_000 });
      expect(page.url()).not.toContain('github.com');
    } finally {
      await context.close();
    }
  });

  test('session negative: unauthenticated API probe fails closed, never 500/503', async ({ request }) => {
    // No session header/cookie of any kind. The official handler owns this
    // path in local mode; an unknown path must fail closed (404-family),
    // never 500 and never the secrets-missing 503.
    const res = await request.get('/api/keystatic/__definitely-not-a-route');
    expect([400, 404, 405]).toContain(res.status());
  });

  test('Rejected local save preserves edits and can be retried', async ({ page }) => {
    const slug = `editor-save-failure-${randomUUID()}`;
    const relativeFile = `content/articles/${slug}.mdx`;
    const file = path.join(ROOT, relativeFile);
    const original = `---\ntitle: Save retry fixture\ndescription: Original summary\ndate: '2026-09-30'\ncategory: basic\ndraft: true\n---\n\nArticle body.\n`;
    const summary = 'Unsaved changes after a rejected save';
    const message = 'This save was rejected';
    const update = '**/api/keystatic/update';

    writeFileSync(file, original, { flag: 'wx' });
    try {
      await page.goto(`/keystatic/collection/articles/item/${slug}`);
      const description = page.getByRole('textbox', { name: '摘要' });
      await description.fill(summary);
      const save = page.getByRole('button', { name: /^save$/i });
      await page.route(update, (route) => route.fulfill({ status: 403, body: message }));

      const [response] = await Promise.all([
        page.waitForResponse((response) =>
          response.url().endsWith('/api/keystatic/update') && response.request().method() === 'POST'
        ),
        save.click()
      ]);
      const addition = response.request().postDataJSON().additions.find(
        (entry: { path: string }) => entry.path === relativeFile
      );
      expect(addition, 'Save must submit the article being edited').toBeDefined();
      expect(parseArticleFrontmatter(Buffer.from(addition.contents, 'base64').toString('utf8')).data.description).toBe(summary);
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      await expect(description).toHaveValue(summary);
      expect(readFileSync(file, 'utf8')).toBe(original);

      await page.unroute(update);
      await save.click();
      await expect.poll(() => parseArticleFrontmatter(readFileSync(file, 'utf8')).data.description).toBe(summary);
    } finally {
      rmSync(file, { force: true });
    }
  });
});
