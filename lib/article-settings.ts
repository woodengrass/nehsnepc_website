export const CATEGORIES = [
  { id: 'basic', label: '基礎攝影', description: '曝光、構圖、對焦等入門基本功。' },
  { id: 'topic', label: '主題攝影', description: '人像、風景、街拍等主題拍攝技法。' },
  { id: 'news', label: '社團動態', description: '活動記錄、招新資訊與作品回顧。' }
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export const CATEGORY_IDS = CATEGORIES.map(({ id }) => id);

export function getCategory(id: string) {
  return CATEGORIES.find((category) => category.id === id);
}

export function isCategoryId(value: string): value is CategoryId {
  return getCategory(value) !== undefined;
}

export const ARTICLE_SOURCE_ROOT = 'assets/articles';
export const ARTICLE_GENERATED_PREFIX = '/images/generated/articles/';
export const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'] as const;
export const MAX_ARTICLE_IMAGE_BYTES = 8 * 1024 * 1024;
export const MIN_ALT_LENGTH = 4;

export function hasImageExtension(filename: string): boolean {
  return IMAGE_EXTS.some((ext) => filename.toLowerCase().endsWith(ext));
}

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
