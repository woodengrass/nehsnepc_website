import { expect, test } from '@playwright/test';

import { parseArticleFrontmatter } from '../../lib/article-frontmatter';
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
    expect(isUrlSafeSlug('portrait')).toBe(true);
    expect(isUrlSafeSlug('light_and_shadow')).toBe(true);
    expect(isUrlSafeSlug('Portrait')).toBe(false);
    expect(isUrlSafeSlug('has space')).toBe(false);
    expect(isIsoCalendarDate('2026-09-02')).toBe(true);
    expect(isIsoCalendarDate('2026-02-30')).toBe(false);
    expect(isIsoCalendarDate('not-a-date')).toBe(false);
  });

  for (const [field, value, date] of [
    ['drafts', 'true', '2026-02-28'],
    ['license', 'CC0', '2026-02-28']
  ]) {
    test(`rejects ${field}: ${value} before publication`, () => {
      const extra = `${field}: ${value}\n`;
      const raw = `---\ntitle: Fixture\ndescription: Fixture\ndate: ${date}\ncategory: basic\n${extra}---\n\nBody.\n`;
      const validation = frontmatterStrictSchema.safeParse(parseArticleFrontmatter(raw).data);
      expect(validation.success).toBe(false);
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

  test('readingMinutes rounds combined CJK/450 and Latin/220 time with minimum 1', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('字'.repeat(674))).toBe(1);
    expect(readingMinutes('字'.repeat(675))).toBe(2);
    expect(readingMinutes('word '.repeat(329))).toBe(1);
    expect(readingMinutes('word '.repeat(330))).toBe(2);
    expect(readingMinutes('字'.repeat(450) + 'word '.repeat(110))).toBe(2);
  });

  test('readingMinutes counts formatted link labels but skips destinations, components, images and code', () => {
    const body = [
      `## ${'字'.repeat(673)}`,
      '- [**光**](https://example.org/photo)',
      '<Figure src="/photo.jpg" alt="光影" caption="練習" />',
      '<Callout>不計入</Callout>',
      '![照片](/image.jpg)',
      '```js\nconst example = 42;\n```'
    ].join('\n\n');
    expect(readingMinutes(body)).toBe(1);
    expect(readingMinutes(body.replace('光**', '光線**'))).toBe(2);
  });
});
