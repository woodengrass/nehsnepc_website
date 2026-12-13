import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test('Article queries sort, filter and relate fixture articles', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'article-queries-'));
  const originalCwd = process.cwd();
  const env: Record<string, string | undefined> = process.env;
  const originalNodeEnv = env.NODE_ENV;
  try {
    const articles = path.join(root, 'content', 'articles');
    mkdirSync(articles, { recursive: true });
    for (const [slug, date, category, draft] of [
      ['last-basic', '2026-09-01', 'basic', false],
      ['next-topic', '2026-09-03', 'topic', false],
      ['starting-point', '2026-09-02', 'basic', true],
      ['first-topic', '2026-09-03', 'topic', false]
    ] as const) {
      writeFileSync(path.join(articles, `${slug}.mdx`),
        `---\ntitle: ${slug}\ndescription: Query fixture\ndate: '${date}'\ncategory: ${category}\ndraft: ${draft}\n---\n\nArticle body.\n`);
    }

    // node:test isolates this file in its own process; the content module captures cwd on import.
    process.chdir(root);
    env.NODE_ENV = 'development';
    const { getAdjacentArticles, getAllArticles, getArticle, getArticlesByCategory, getRelatedArticles } =
      await import('../../lib/content');
    const slugs = (items: { slug: string }[]) => items.map(({ slug }) => slug);
    assert.deepEqual(slugs(getAllArticles(true)), ['first-topic', 'next-topic', 'starting-point', 'last-basic']);
    assert.deepEqual(slugs(getAllArticles(false)), ['first-topic', 'next-topic', 'last-basic']);
    assert.equal(Object.hasOwn(getAllArticles(false)[0], 'content'), false);
    const article = getArticle('starting-point');
    assert.equal(article?.slug, 'starting-point');
    assert.equal(article.category, 'basic');
    assert.equal(article.readingMinutes, 1);
    assert.deepEqual(slugs(getArticlesByCategory('basic')), ['starting-point', 'last-basic']);
    assert.deepEqual(slugs(getRelatedArticles('starting-point', 2)), ['last-basic', 'first-topic']);
    const { newer, older } = getAdjacentArticles('starting-point');
    assert.equal(newer?.slug, 'next-topic');
    assert.equal(older?.slug, 'last-basic');
  } finally {
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
  }
});
