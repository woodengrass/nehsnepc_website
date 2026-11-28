import fs from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

import { parseArticleFrontmatter } from './article-frontmatter';
import { CATEGORIES, getCategory, isCategoryId } from './content-contract';
import type { CategoryId } from './content-contract';

export { CATEGORIES, getCategory, isCategoryId };
export type { CategoryId };

const dateSchema = z
  .union([z.string(), z.date()])
  .transform((value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value));

const frontmatterSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  date: dateSchema,
  updated: dateSchema.optional(),
  category: z.string().refine(isCategoryId, 'Unknown category'),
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

function parseArticleFile(fileName: string): Article | null {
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
    ...parsed.data,
    slug,
    readingMinutes: readingMinutes(content),
    content
  };
}

function shouldIncludeDrafts(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export function getAllArticles(includeDrafts = shouldIncludeDrafts()): ArticleMeta[] {
  if (!fs.existsSync(ARTICLES_DIR)) return [];
  return fs
    .readdirSync(ARTICLES_DIR)
    .filter((fileName) => /\.mdx?$/.test(fileName))
    .map(parseArticleFile)
    .filter((article): article is Article => article !== null)
    .filter((article) => includeDrafts || !article.draft)
    // 新到舊；同日期依 slug 排序，讓上一篇／下一篇在每次建置都穩定。
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export function getArticle(slug: string): Article | null {
  if (!fs.existsSync(ARTICLES_DIR)) return null;
  const fileName = fs
    .readdirSync(ARTICLES_DIR)
    .find((name) => name.replace(/\.mdx?$/, '') === slug);
  if (!fileName) return null;
  const article = parseArticleFile(fileName);
  if (!article) return null;
  if (article.draft && !shouldIncludeDrafts()) return null;
  return article;
}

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
