import { expect, test } from '@playwright/test';

import { readingMinutes } from '../../lib/content';
import {
  ALLOWED_CATEGORIES,
  ISO_DATE_RE,
  SLUG_RE,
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

  test('contract constants match the documented allowlist', () => {
    expect([...ALLOWED_CATEGORIES]).toEqual(['basic', 'topic', 'news']);
    expect(ISO_DATE_RE.source).toBe('^\\d{4}-\\d{2}-\\d{2}$');
    expect(SLUG_RE.test('example')).toBe(true);
    expect(SLUG_RE.test('exposure_and_brightness')).toBe(true);
    expect(isUrlSafeSlug('Example')).toBe(false);
    expect(isUrlSafeSlug('has space')).toBe(false);
    expect(isIsoCalendarDate('2026-09-02')).toBe(true);
    expect(isIsoCalendarDate('2026-02-30')).toBe(false);
    expect(isIsoCalendarDate('not-a-date')).toBe(false);
  });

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
