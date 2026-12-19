import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GET as rss } from '../app/rss.xml/route.js';
import sitemap from '../app/sitemap.js';
import { parseArticleFrontmatter } from '../lib/article-frontmatter.js';
import { inspectArticleBody } from '../lib/article-mdx-options.js';
import {
  ARTICLE_GENERATED_PREFIX, ARTICLE_SOURCE_ROOT, MAX_ARTICLE_IMAGE_BYTES, MIN_ALT_LENGTH, hasImageExtension
} from '../lib/article-settings.js';
import {
  MODEL_PREFIX, frontmatterStrictSchema, isAllowedCoverPath, isAllowedModelPath, isUrlSafeSlug
} from '../lib/content-contract.js';
import { getAllArticles } from '../lib/content.js';
import { formatDate } from '../lib/format.js';
import { isFigureSource } from '../lib/figure-source.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const articlesDir = path.join(root, 'content/articles');
const sourceRoot = path.join(root, ARTICLE_SOURCE_ROOT);
const errors: string[] = [];
const blockProps: Record<string, Record<string, 'string' | 'number' | 'boolean' | 'dimension'>> = {
  Figure: { src: 'string', alt: 'string', caption: 'string', source: 'string', width: 'dimension', height: 'dimension' },
  ComparisonFigure: {
    leftSrc: 'string', leftAlt: 'string', leftLabel: 'string',
    rightSrc: 'string', rightAlt: 'string', rightLabel: 'string',
    caption: 'string', source: 'string'
  },
  Callout: { type: 'string', title: 'string' },
  Model3D: {
    src: 'string', alt: 'string', poster: 'string', caption: 'string', aspect: 'string',
    autoRotate: 'boolean', exposure: 'number', interactionPrompt: 'string'
  }
};

function frontmatterLine(raw: string, key: string): number {
  const lines = raw.split('\n');
  for (let i = 1; i < lines.length && lines[i].trim() !== '---'; i++) {
    if (lines[i].match(/^([A-Za-z0-9_-]+)\s*:/)?.[1] === key) return i + 1;
  }
  return 1;
}

function publicFileExists(value: string): boolean {
  return fs.existsSync(path.join(root, 'public', value.split(/[?#]/, 1)[0]));
}

function managedImageError(src: string | undefined): string | undefined {
  if (!src || !isAllowedCoverPath(src)) {
    return `${JSON.stringify(src)} must use a managed ${ARTICLE_GENERATED_PREFIX} path with an image extension`;
  }
  const rel = src.slice(ARTICLE_GENERATED_PREFIX.length).split(/[?#]/, 1)[0];
  if (rel.includes('..') || rel.includes('\\')) return `unsafe image path: ${src}`;
  const file = path.join(sourceRoot, rel);
  try {
    const stats = fs.statSync(file);
    if (fs.realpathSync(file) !== file || !stats.isFile()) return `not a regular versioned image: ${rel}`;
    if (stats.size === 0) return `empty source: ${rel}`;
    if (stats.size > MAX_ARTICLE_IMAGE_BYTES) return `source exceeds ${MAX_ARTICLE_IMAGE_BYTES / 1024 ** 2} MiB: ${rel}`;
  } catch {
    return `versioned source missing: ${ARTICLE_SOURCE_ROOT}/${rel}`;
  }
}

async function validateArticle(file: string, slug: string): Promise<boolean> {
  const raw = fs.readFileSync(path.join(articlesDir, file), 'utf8');
  const fail = (line: number, message: string) => errors.push(`${slug}:${line}: ${message}`);
  let article: ReturnType<typeof parseArticleFrontmatter>;
  try {
    article = parseArticleFrontmatter(raw);
  } catch (error) {
    fail(1, `frontmatter: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
  const frontmatter = frontmatterStrictSchema.safeParse(article.data);
  if (!frontmatter.success) {
    for (const issue of frontmatter.error.issues) {
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) {
          fail(frontmatterLine(raw, key), key === 'license'
            ? 'license: articles use the site-wide CC BY-SA 4.0 license'
            : `frontmatter: unknown key ${JSON.stringify(key)}`);
        }
      } else {
        fail(frontmatterLine(raw, String(issue.path[0])), `${issue.path.join('.') || 'frontmatter'}: ${issue.message}`);
      }
    }
    return false;
  }
  const { cover, draft, date, updated } = frontmatter.data;
  if (cover !== undefined) {
    const error = managedImageError(cover);
    if (error) fail(frontmatterLine(raw, 'cover'), `cover: ${error}`);
  }

  try {
    const { components, images } = await inspectArticleBody(article.content);
    const bodyOffset = raw.split('\n').length - article.content.split('\n').length;
    for (const { name, line, props, spread } of components) {
      const componentLine = line + bodyOffset;
      if (/^[a-z][\w-]*$/.test(name)) continue;
      if (!Object.hasOwn(blockProps, name)) {
        fail(componentLine, `unknown MDX component <${name}> (allowed: ${Object.keys(blockProps).join(', ')})`);
        continue;
      }
      if (spread) fail(componentLine, `${name}: spread props are not supported`);
      for (const [key, value] of props) {
        const expected = Object.hasOwn(blockProps[name], key) ? blockProps[name][key] : undefined;
        if (!expected) {
          fail(componentLine, `${name}: unknown prop ${key}`);
        } else if (expected === 'dimension') {
          if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
            fail(componentLine, `${name}: legacy ${key} must be a positive integer when present`);
          }
        } else if (typeof value !== expected) {
          fail(componentLine, `${name}: ${key} must be a literal ${expected}`);
        }
      }
      if (name === 'ComparisonFigure') {
        for (const key of ['leftLabel', 'rightLabel']) {
          const label = props.get(key);
          if (typeof label !== 'string' || !label.trim()) fail(componentLine, `${name}: ${key} is required`);
        }
      }
      if ((name === 'Figure' || name === 'ComparisonFigure') && props.get('source')) {
        const caption = props.get('caption');
        if (!isFigureSource(props.get('source')) || typeof caption !== 'string' || !caption.trim()) {
          fail(componentLine, `${name}: source requires an HTTP(S) URL and a caption`);
        }
      }
      if (name === 'Callout' && props.has('type') && !['note', 'tip', 'warning'].includes(String(props.get('type')))) {
        fail(componentLine, 'Callout: type must be note, tip, or warning');
      }
      if (name === 'Model3D') {
        const src = props.get('src');
        if (typeof src !== 'string' || !isAllowedModelPath(src) || !publicFileExists(src)) {
          fail(componentLine, `Model3D: src must name an existing GLB under ${MODEL_PREFIX}`);
        }
        const alt = props.get('alt');
        if (typeof alt !== 'string' || alt.trim().length < MIN_ALT_LENGTH) {
          fail(componentLine, `Model3D: alt must be meaningful text (at least ${MIN_ALT_LENGTH} chars)`);
        }
      }
    }

    for (const { src, alt, line, kind } of images) {
      const imageLine = line + bodyOffset;
      if (kind === 'img' && !src?.startsWith(ARTICLE_GENERATED_PREFIX)) {
        if (src && /^(https?:)?\/\//i.test(src)) fail(imageLine, `img: external src ${JSON.stringify(src)} has no allowlist entry`);
        continue;
      }
      if (kind === 'Model3D poster' && !src?.startsWith(ARTICLE_GENERATED_PREFIX)) {
        if (!src?.startsWith('/images/generated/') || !publicFileExists(src)) {
          fail(imageLine, 'Model3D: poster must name an existing image under /images/generated/');
        }
        continue;
      }
      const error = managedImageError(src);
      if (error) fail(imageLine, `${kind}: ${error}`);
      if ((kind === 'Figure' || kind === 'ComparisonFigure' || kind === 'Markdown image') && (alt?.trim().length ?? 0) < MIN_ALT_LENGTH) {
        fail(imageLine, `${kind}: alt must be meaningful text (at least ${MIN_ALT_LENGTH} chars)`);
      }
    }
  } catch (error) {
    fail(1, `mdx: compilation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  formatDate(date);
  if (updated !== undefined) formatDate(updated);
  return !draft;
}

// Derivatives replace the extension, including for sources left behind by editor saves.
if (fs.existsSync(sourceRoot)) {
  const sources = new Map<string, string>();
  for (const file of fs.readdirSync(sourceRoot, { recursive: true, encoding: 'utf8' }).sort()) {
    if (!hasImageExtension(file)) continue;
    const stem = file.slice(0, -path.extname(file).length);
    const previous = sources.get(stem);
    if (previous) {
      errors.push(`${previous} and ${file}: rename one image to a different basename and update its references; both generate the same derivatives`);
    }
    sources.set(stem, file);
  }
}

const files = fs.existsSync(articlesDir)
  ? fs.readdirSync(articlesDir).filter((file) => /\.mdx?$/.test(file)).sort()
  : [];
if (files.length === 0) errors.push('articles: 0 files under content/articles/*.{md,mdx}');
const slugs = new Set<string>();
const published = new Set<string>();
for (const file of files) {
  const slug = file.replace(/\.mdx?$/, '');
  if (!isUrlSafeSlug(slug)) errors.push(`${slug}:1: slug must be URL-safe (lowercase alphanumerics with - or _)`);
  if (slugs.has(slug)) errors.push(`${slug}:1: duplicate slug across .md/.mdx`);
  slugs.add(slug);
  if (await validateArticle(file, slug)) published.add(slug);
}

if (errors.length === 0) {
  const publicArticles = getAllArticles(false);
  if (publicArticles.length !== published.size || publicArticles.some(({ slug }) => !published.has(slug))) {
    errors.push('parity: published articles from validation and runtime differ');
  }
  const sitemapPaths = new Set(sitemap().map(({ url }) => new URL(url).pathname));
  const publicBySlug = new Map(publicArticles.map((article) => [article.slug, article]));
  const rssXml = await (await rss()).text();
  const rssItems = new Map<string, string>();
  for (const item of rssXml.matchAll(/<item>[\s\S]*?<\/item>/g)) {
    const link = item[0].match(/<link>([^<]+)<\/link>/)?.[1];
    if (link) rssItems.set(new URL(link).pathname, item[0]);
  }
  for (const slug of slugs) {
    const route = `/tutorial/${slug}`;
    const item = rssItems.get(route);
    if (sitemapPaths.has(route) !== published.has(slug)) {
      errors.push(`parity: ${route} sitemap visibility does not match draft state`);
    }
    const article = publicBySlug.get(slug);
    if (item ? !article || !item.includes(`<pubDate>${new Date(`${article.date}T00:00:00Z`).toUTCString()}</pubDate>`) : article) {
      errors.push(`parity: ${route} RSS item or pubDate does not match the published article`);
    }
  }
}

console.log(`[content:validate] files=${files.length} nonDraft=${published.size} errors=${errors.length} warnings=0`);
if (errors.length > 0) {
  for (const message of errors) console.log(`[content:validate] ERROR ${message}`);
  console.log(`[content:validate] FAILED with ${errors.length} error(s)`);
  process.exitCode = 1;
} else {
  console.log('[content:validate] OK');
}
