import { expect, test } from '@playwright/test';

import { parseArticleFrontmatter } from '../../lib/article-frontmatter';
import { parsePreviewMdx } from '../../lib/preview/frontmatter';
import { readingMinutes } from '../../lib/content';
import {
  frontmatterStrictSchema,
  isIsoCalendarDate,
  isUrlSafeSlug
} from '../../lib/content-contract';

test.describe('article contract', () => {
  test('strict schema defaults missing draft to false and preserves explicit true', () => {
    const required = {
      title: 'T',
      description: 'D',
      date: '2026-09-02',
      category: 'basic'
    };
    expect(frontmatterStrictSchema.parse(required)).toMatchObject({
      tags: [],
      draft: false,
      author: 'NEHS 攝影社'
    });
    expect(frontmatterStrictSchema.parse({ ...required, draft: true }).draft).toBe(true);
  });

  test('validates slug and calendar boundaries', () => {
    expect(isUrlSafeSlug('example')).toBe(true);
    expect(isUrlSafeSlug('exposure_and_brightness')).toBe(true);
    expect(isUrlSafeSlug('Example')).toBe(false);
    expect(isUrlSafeSlug('has space')).toBe(false);
    expect(isIsoCalendarDate('2026-09-02')).toBe(true);
    expect(isIsoCalendarDate('2026-02-30')).toBe(false);
    expect(isIsoCalendarDate('not-a-date')).toBe(false);
  });

  for (const [field, value, date] of [
    ['date', '2026-02-30', '2026-02-30'],
    ['drafts', 'true', '2026-02-28'],
    ['license', 'CC0', '2026-02-28']
  ]) {
    test(`rejects ${field}: ${value} before publication and warns in preview`, () => {
      const extra = field === 'date' ? '' : `${field}: ${value}\n`;
      const raw = `---\ntitle: Fixture\ndescription: Fixture\ndate: ${date}\ncategory: basic\n${extra}---\n\nBody.\n`;
      const validation = frontmatterStrictSchema.safeParse(parseArticleFrontmatter(raw).data);
      expect(validation.success).toBe(false);
      expect(parsePreviewMdx(raw, 'fixture').warnings.join('\n')).toContain(field);
    });
  }

  test('title/description required, ISO dates enforced, tags unique', () => {
    expect(frontmatterStrictSchema.safeParse({ description: 'D', date: '2026-09-02', category: 'basic' }).success).toBe(false);
    expect(frontmatterStrictSchema.safeParse({ title: 'T', date: '2026-09-02', category: 'basic' }).success).toBe(false);
    expect(
      frontmatterStrictSchema.safeParse({ title: 'T', description: 'D', date: '09/02/2026', category: 'basic' }).success
    ).toBe(false);
    expect(
      frontmatterStrictSchema.safeParse({ title: 'T', description: 'D', date: '2026-02-30', category: 'basic' }).success
    ).toBe(false);
    expect(
      frontmatterStrictSchema.safeParse({ title: 'T', description: 'D', date: '2026-09-02', category: 'nope' }).success
    ).toBe(false);
    expect(
      frontmatterStrictSchema.safeParse({
        title: 'T',
        description: 'D',
        date: '2026-09-02',
        category: 'basic',
        tags: ['a', 'a']
      }).success
    ).toBe(false);
    expect(
      frontmatterStrictSchema.safeParse({
        title: 'T',
        description: 'D',
        date: '2026-09-02',
        category: 'basic',
        cover: '/images/generated/hero-1280.webp'
      }).success
    ).toBe(false);
  });

  test('readingMinutes uses CJK/400 + latin/220 with minimum 1', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('字'.repeat(400))).toBe(1);
    expect(readingMinutes('字'.repeat(800))).toBe(2);
    expect(readingMinutes(Array(220).fill('word').join(' '))).toBe(1);
    expect(readingMinutes(Array(440).fill('word').join(' '))).toBe(2);
  });
});
