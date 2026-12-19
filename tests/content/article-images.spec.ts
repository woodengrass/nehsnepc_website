import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const script = 'scripts/optimize_article_images.js';
const source = 'assets/articles/probe';
const imagePath = (name: string) => `/images/generated/articles/probe/${name}.jpg`;

function imageFixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'article-images-'));
  mkdirSync(path.join(root, 'scripts'));
  mkdirSync(path.join(root, source), { recursive: true });
  mkdirSync(path.join(root, 'content/articles'), { recursive: true });
  cpSync(script, path.join(root, script));
  cpSync('lib', path.join(root, 'lib'), { recursive: true });
  symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'), 'junction');
  writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
  return {
    root,
    run: (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8', timeout: 15_000 })
  };
}

test('validation rejects different extensions sharing a derivative basename in one directory', () => {
  const { root } = imageFixture();
  try {
    const validator = 'scripts/validate_articles.ts';
    for (const file of [validator, 'app/rss.xml/route.ts', 'app/sitemap.ts', 'tsconfig.json']) {
      cpSync(file, path.join(root, file));
    }
    writeFileSync(path.join(root, 'content/articles/probe.mdx'),
      `---\ntitle: Probe\ndescription: Fixture\ncategory: basic\ndate: 2026-01-01\ncover: ${imagePath('cover')}\ncoverAlt: Probe cover\n---\n\n<h2><a href="/lens">Light</a></h2>`);
    writeFileSync(path.join(root, source, 'cover.jpg'), 'cover');
    const validate = () => spawnSync(process.execPath, ['--import', 'tsx', validator], { cwd: root, encoding: 'utf8' });
    const valid = validate();
    expect(valid.status, valid.stdout + valid.stderr).toBe(0);
    writeFileSync(path.join(root, source, 'cover.png'), 'inline');
    const collision = validate();
    expect(collision.status, collision.stdout + collision.stderr).toBe(1);
    expect(collision.stdout).toMatch(/cover\.jpg.*cover\.png.*rename/i);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test('prebuild image generator rejects referenced empty, oversize, and symlinked sources', () => {
  const { root, run } = imageFixture();
  try {
    writeFileSync(path.join(root, source, 'empty.jpg'), '');
    writeFileSync(path.join(root, source, 'oversize.jpg'), '');
    truncateSync(path.join(root, source, 'oversize.jpg'), 8 * 1024 * 1024 + 1);
    symlinkSync('oversize.jpg', path.join(root, source, 'linked.jpg'));

    const fixtures = {
      empty: `---\ncover: ${imagePath('empty')}\n---\n`,
      oversize: `<Figure src={"${imagePath('oversize')}"} alt="Probe" />`,
      linked: `![Probe][image]\n\n[image]: ${imagePath('linked')}`
    };
    for (const [name, mdx] of Object.entries(fixtures)) {
      writeFileSync(path.join(root, `content/articles/${name}.mdx`), mdx);
    }
    const result = run();
    expect(result.status, result.stderr).toBe(1);
    for (const name of ['empty', 'oversize', 'linked']) {
      expect(result.stderr).toContain(`ERROR content/articles/${name}.mdx: ${imagePath(name)}`);
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test('phone orientation determines fallback, srcset and manifest dimensions', async () => {
  const { root, run } = imageFixture();
  try {
    await sharp({ create: { width: 1920, height: 1280, channels: 3, background: '#e62' } })
      .jpeg().withMetadata({ orientation: 6 }).toFile(path.join(root, source, 'phone.jpg'));
    const result = run();
    expect(result.status, result.stderr).toBe(0);
    const { items } = JSON.parse(readFileSync(path.join(root, 'public/images/generated/articles.manifest.json'), 'utf8'));
    expect(items['probe/phone.jpg']).toMatchObject({ width: 1280, height: 1920, widths: [640, 1280] });
    for (const [name, width, height] of [
      ['phone.jpg', 1280, 1920], ['phone-640.avif', 640, 960], ['phone-640.webp', 640, 960]
    ] as const) {
      const rendered = await sharp(path.join(root, 'public/images/generated/articles/probe', name)).metadata();
      expect(rendered).toMatchObject({ width, height });
      expect(rendered.orientation).toBeUndefined();
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test('production prunes draft-only files after unpublishing and keeps shared media', async () => {
  const { root, run } = imageFixture();
  try {
    const image = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#e62' } }).jpeg().toBuffer();
    for (const name of ['published', 'shared', 'unreferenced']) {
      writeFileSync(path.join(root, source, `${name}.jpg`), image);
    }
    const writeArticle = (slug: string, draft: boolean, body: string) =>
      writeFileSync(path.join(root, `content/articles/${slug}.mdx`), `---\ndraft: ${draft}\n---\n\n${body}`);
    writeArticle('unpublished', false, `<Figure src={"${imagePath('published')}"} alt="Test photo" />\n\n![Shared photo](${imagePath('shared')})`);
    writeArticle('remaining', false, `![Shared photo][pic]\n\n[pic]: ${imagePath('shared')}`);
    const manifest = () => JSON.parse(readFileSync(path.join(root, 'public/images/generated/articles.manifest.json'), 'utf8')).items;
    expect(run('--published-only').status).toBe(0);
    expect(Object.keys(manifest())).toEqual(['probe/published.jpg', 'probe/shared.jpg']);
    writeArticle('unpublished', true, `<Figure src="${imagePath('published')}" alt="Test photo" />`);
    expect(run('--published-only').status).toBe(0);
    expect(Object.keys(manifest())).toEqual(['probe/shared.jpg']);
    expect(existsSync(path.join(root, 'public', imagePath('published')))).toBe(false);
    expect(run().status).toBe(0);
    expect(existsSync(path.join(root, 'public', imagePath('published')))).toBe(true);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
