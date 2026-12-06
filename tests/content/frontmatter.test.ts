import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('article reader rejects non-YAML frontmatter engines', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'article-frontmatter-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const articles = join(root, 'content', 'articles');
  mkdirSync(articles, { recursive: true });
  const fields = { title: 'Fixture', description: 'Fixture', date: '2026-10-01', category: 'basic' };
  const data = JSON.stringify(fields);
  writeFileSync(join(articles, 'javascript.mdx'), `\uFEFF--- Js\r\n(${data})\r\n---\r\n# Fixture`);
  writeFileSync(join(articles, 'json.mdx'), `---json\n${data}\n---\n# Fixture`);
  writeFileSync(join(articles, 'yaml.mdx'), `---yaml\n${data}\n---\n# Fixture`);

  const source = `
    import { getAllArticles } from ${JSON.stringify(new URL('../../lib/content.ts', import.meta.url).href)};
    console.log(JSON.stringify(getAllArticles().map(({ slug }) => slug)));
  `;
  const output = execFileSync(process.execPath, ['--import', import.meta.resolve('tsx'), '--input-type=module', '--eval', source], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8'
  });
  assert.deepEqual(JSON.parse(output), ['yaml']);
});
