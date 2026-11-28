import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// Task 9: mocked browser-to-GitHub failures + OAuth/session negatives.
//
// Runs under playwright.local.config.ts (fixed-port loopback admin:dev).
// GitHub is never contacted: failures are injected with page.route so the
// recoverable-UI contract (still renders, never writes/commits) is proven
// deterministically.

const ROOT = process.cwd();
const WATCHED_FILE = path.join(ROOT, 'content', 'articles', 'example.mdx');

test.describe('mocked github failures (loopback, no live github)', () => {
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

  for (const status of [401, 403]) {
    test(`mocked ${status} mutation failure: editor keeps changes and allows retry`, async ({ page }) => {
      const slug = `editor-save-failure-${randomUUID()}`;
      const relativeFile = `content/articles/${slug}.mdx`;
      const file = path.join(ROOT, relativeFile);
      const original = readFileSync(WATCHED_FILE, 'utf8');
      const summary = `Unsaved changes after HTTP ${status}`;
      const message = `keystatic-mocked-github-${status}`;
      const update = '**/api/keystatic/update';

      writeFileSync(file, original, { flag: 'wx' });
      try {
        await page.goto(`/keystatic/collection/articles/item/${slug}`);
        const description = page.getByRole('textbox', { name: '摘要' });
        await description.fill(summary);
        const save = page.getByRole('button', { name: /^save$/i });
        await page.route(update, (route) => route.fulfill({ status, body: message }));

        const failed = page.waitForResponse((response) =>
          response.url().endsWith('/api/keystatic/update') && response.request().method() === 'POST'
        );
        await save.click();
        const response = await failed;
        expect(response.status()).toBe(status);
        const addition = response.request().postDataJSON().additions.find(
          (entry: { path: string }) => entry.path === relativeFile
        );
        expect(addition, 'Save must submit the article being edited').toBeDefined();
        expect(Buffer.from(addition.contents, 'base64').toString('utf8')).toContain(summary);
        await expect(page.getByText(message, { exact: true })).toBeVisible();
        await expect(description).toHaveValue(summary);
        expect(readFileSync(file, 'utf8')).toBe(original);

        await page.unroute(update);
        await save.click();
        await expect.poll(() => readFileSync(file, 'utf8')).toContain(summary);
      } finally {
        rmSync(file, { force: true });
      }
    });
  }
});
