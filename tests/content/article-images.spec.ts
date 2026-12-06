import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test('prebuild image generator rejects referenced empty, oversize, and symlinked sources', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'article-images-'));
  const script = 'scripts/optimize_article_images.js';
  const frontmatterParser = 'lib/article-frontmatter.ts';
  const source = 'assets/articles/probe';
  const cover = (name: string) => `/images/generated/articles/probe/${name}.jpg`;
  try {
    mkdirSync(path.join(root, 'scripts'));
    mkdirSync(path.join(root, 'lib'));
    mkdirSync(path.join(root, source), { recursive: true });
    mkdirSync(path.join(root, 'content/articles'), { recursive: true });
    cpSync(script, path.join(root, script));
    cpSync(frontmatterParser, path.join(root, frontmatterParser));
    symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'), 'junction');
    writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
    writeFileSync(path.join(root, source, 'empty.jpg'), '');
    writeFileSync(path.join(root, source, 'oversize.jpg'), '');
    truncateSync(path.join(root, source, 'oversize.jpg'), 8 * 1024 * 1024 + 1);
    symlinkSync('oversize.jpg', path.join(root, source, 'linked.jpg'));

    const fixtures = {
      empty: `---\ncover: ${cover('empty')}\n---\n`,
      oversize: `<Figure src={"${cover('oversize')}"} alt="Probe" width={800} height={600} />`,
      linked: `![Probe][image]\n\n[image]: ${cover('linked')}`
    };
    for (const [name, mdx] of Object.entries(fixtures)) {
      writeFileSync(path.join(root, `content/articles/${name}.mdx`), mdx);
    }
    const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', timeout: 15_000 });
    expect(result.status, result.stderr).toBe(1);
    for (const name of ['empty', 'oversize', 'linked']) {
      expect(result.stderr).toContain(`ERROR content/articles/${name}.mdx: ${cover(name)}`);
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
