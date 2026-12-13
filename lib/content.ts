import fs from 'node:fs';
import path from 'node:path';

import { cache } from 'react';
import { z } from 'zod';

import { parseArticleFrontmatter } from './article-frontmatter';
import { CATEGORY_IDS, isIsoCalendarDate } from './article-settings';
import type { CategoryId } from './article-settings';
import { isUrlSafeSlug } from './content-contract';

export { CATEGORIES, getCategory, isCategoryId } from './article-settings';
export type { CategoryId };

const dateSchema = z.string().refine(isIsoCalendarDate);

const frontmatterSchema = z.strictObject({
  title: z.string().min(1),
  description: z.string().min(1),
  date: dateSchema,
  updated: dateSchema.optional(),
  category: z.enum(CATEGORY_IDS),
  tags: z.array(z.string()).default([]),
  cover: z.string().optional(),
  coverAlt: z.string().optional(),
  draft: z.boolean().default(false),
  author: z.string().default('NEHS 攝影社')
});

export type ArticleFrontmatter = z.infer<typeof frontmatterSchema>;
export type ArticleMeta = ArticleFrontmatter & { slug: string; readingMinutes: number };
export type Article = ArticleMeta & { content: string };

const ARTICLES_DIR = path.join(process.cwd(), 'content', 'articles');

const CJK_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;

export function readingMinutes(text: string): number {
  const cjkCharacters = (text.match(CJK_PATTERN) ?? []).length;
  const latinWords = (text.replace(CJK_PATTERN, ' ').match(/[A-Za-z0-9'_-]+/g) ?? []).length;
  return Math.max(1, Math.round(cjkCharacters / 400 + latinWords / 220));
}

const readArticle = cache(function readArticle(fileName: string): { meta: ArticleMeta; content: string } | null {
  const slug = fileName.replace(/\.mdx?$/, '');
  const filePath = path.join(ARTICLES_DIR, fileName);
  const raw = fs.readFileSync(filePath, 'utf8');
  let frontmatter: ReturnType<typeof parseArticleFrontmatter>;
  try {
    frontmatter = parseArticleFrontmatter(raw);
  } catch (error) {
    console.warn(`[content] Skipping ${fileName}: invalid frontmatter`, error);
    return null;
  }
  const { data, content } = frontmatter;
  const parsed = frontmatterSchema.safeParse(data);
  if (!parsed.success) {
    console.warn(`[content] Skipping ${fileName}: invalid frontmatter`, parsed.error.flatten().fieldErrors);
    return null;
  }
  return {
    meta: { ...parsed.data, slug, readingMinutes: readingMinutes(content) },
    content
  };
});

function shouldIncludeDrafts(): boolean {
  return process.env.NODE_ENV !== 'production';
}

const readArticleIndex = cache(function readArticleIndex(): ArticleMeta[] {
  if (!fs.existsSync(ARTICLES_DIR)) return [];
  return fs
    .readdirSync(ARTICLES_DIR, { withFileTypes: true })
    .filter((file) => file.isFile() && /\.mdx?$/.test(file.name))
    .map((file) => readArticle(file.name))
    .flatMap((article) => article ? [article.meta] : [])
    // 新到舊；同日期依 slug 排序，讓上一篇／下一篇在每次建置都穩定。
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
});

// Production workers share one metadata index across prerenders of the same
// checkout. Dev only uses the request cache so editor saves show up immediately.
let productionIndex: ArticleMeta[] | undefined;

export const getAllArticles = cache(function getAllArticles(includeDrafts = shouldIncludeDrafts()): ArticleMeta[] {
  const articles = shouldIncludeDrafts() ? readArticleIndex() : (productionIndex ??= readArticleIndex());
  return articles.filter((article) => includeDrafts || !article.draft);
});

export const getArticle = cache(function getArticle(slug: string): Article | null {
  if (!isUrlSafeSlug(slug)) return null;
  const fileName = [`${slug}.mdx`, `${slug}.md`].find((name) => fs.existsSync(path.join(ARTICLES_DIR, name)));
  if (!fileName) return null;
  const article = readArticle(fileName);
  if (!article) return null;
  if (article.meta.draft && !shouldIncludeDrafts()) return null;
  return { ...article.meta, content: article.content };
});

export function getArticlesByCategory(id: CategoryId): ArticleMeta[] {
  return getAllArticles().filter((article) => article.category === id);
}

export function getRelatedArticles(slug: string, limit = 2): ArticleMeta[] {
  const articles = getAllArticles();
  const article = articles.find((item) => item.slug === slug);
  if (!article) return [];
  const sameCategory = articles.filter((item) => item.slug !== slug && item.category === article.category);
  const others = articles.filter((item) => item.slug !== slug && item.category !== article.category);
  return [...sameCategory, ...others].slice(0, limit);
}

export function getAdjacentArticles(slug: string): { newer: ArticleMeta | null; older: ArticleMeta | null } {
  const articles = getAllArticles();
  const index = articles.findIndex((item) => item.slug === slug);
  return {
    newer: index > 0 ? articles[index - 1] : null,
    older: index >= 0 && index < articles.length - 1 ? articles[index + 1] : null
  };
}
