import { z } from 'zod';
import {
  ARTICLE_GENERATED_PREFIX,
  CATEGORY_IDS,
  ISO_DATE_RE,
  MIN_ALT_LENGTH,
  hasImageExtension,
  isIsoCalendarDate
} from './article-settings';

export { isIsoCalendarDate } from './article-settings';

/**
 * Centralized article contract.
 *
 * `lib/content.ts` stays the loose runtime reader (warn-skip as
 * defense-in-depth). This module is the strict build-time contract consumed by
 * `scripts/validate_articles.ts` (fail-fast) and re-exported by
 * `lib/content.ts` so valid public behavior never diverges.
 *
 * Repository validation also enforces cross-field and full-MDX checks that
 * individual editor fields cannot enforce.
 *
 * Article covers and Figure sources are editor-managed paths under
 * `/images/generated/articles/<slug>/…`, backed by versioned sources under
 * `assets/articles/<slug>/…`. Anything else fails.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const SLUG_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

/** Public-path prefix accepted for optimized GLB models. */
export const MODEL_PREFIX = '/models/opt/';

export const MODEL_EXT = '.glb' as const;

export function isUrlSafeSlug(value: string): boolean {
  return SLUG_RE.test(value);
}

export function isAllowedCoverPath(value: string): boolean {
  return value === value.trim() &&
    value.startsWith(ARTICLE_GENERATED_PREFIX) &&
    hasImageExtension(value.split(/[?#]/, 1)[0]);
}

export function isAllowedModelPath(value: string): boolean {
  if (!value.startsWith(MODEL_PREFIX)) return false;
  return value.toLowerCase().endsWith(MODEL_EXT);
}

// ---------------------------------------------------------------------------
// Frontmatter schema (the runtime reader only checks frontmatter shape)
// ---------------------------------------------------------------------------

export const isoDateSchema = z
  .string()
  .regex(ISO_DATE_RE, 'date must be ISO YYYY-MM-DD')
  .refine(isIsoCalendarDate, 'date must be a real calendar date');

export function validateTags(tags: string[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  tags.forEach((tag, index) => {
    const trimmed = tag.trim();
    if (trimmed.length === 0) {
      errors.push(`tags[${index}] must be non-empty after trimming`);
      return;
    }
    if (trimmed !== tag) {
      errors.push(`tags[${index}] must be trimmed (got ${JSON.stringify(tag)})`);
    }
    if (seen.has(trimmed)) {
      errors.push(`tags[${index}] duplicate tag ${JSON.stringify(trimmed)}`);
    }
    seen.add(trimmed);
  });
  return errors;
}

export function validateCoverPairing(cover: string | undefined, coverAlt: string | undefined): string[] {
  const errors: string[] = [];
  const hasCover = cover !== undefined && cover.trim().length > 0;
  const hasAlt = coverAlt !== undefined && coverAlt.trim().length > 0;
  const coverPresent = cover !== undefined;
  const altPresent = coverAlt !== undefined;
  // Empty-string values are never valid pairings.
  if ((coverPresent && !hasCover) || (altPresent && !hasAlt)) {
    errors.push('cover/coverAlt must both be absent or both be non-empty strings');
    return errors;
  }
  if (hasCover !== hasAlt) {
    errors.push('cover/coverAlt must both be absent or both be present (pairing required)');
    return errors;
  }
  if (hasCover && hasAlt) {
    if (!isAllowedCoverPath(cover!)) {
      errors.push(`cover path ${JSON.stringify(cover)} must start with ${ARTICLE_GENERATED_PREFIX} and end with an image extension`);
    }
    if (coverAlt!.trim().length < MIN_ALT_LENGTH) {
      errors.push(`coverAlt must be at least ${MIN_ALT_LENGTH} characters of meaningful text`);
    }
  }
  return errors;
}

export const frontmatterStrictSchema = z
  .strictObject({
    title: z.string().min(1, 'title is required and must be non-empty'),
    description: z.string().min(1, 'description is required and must be non-empty'),
    date: isoDateSchema,
    updated: isoDateSchema.optional(),
    category: z.enum(CATEGORY_IDS),
    tags: z
      .array(z.string())
      .default([])
      .superRefine((tags, ctx) => {
        for (const message of validateTags(tags)) {
          ctx.addIssue({ code: 'custom', message });
        }
      }),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    // Hand-written files default to published; the editor defaults to draft.
    draft: z.boolean().default(false),
    author: z.string().default('NEHS 攝影社')
  })
  .superRefine((data, ctx) => {
    for (const message of validateCoverPairing(data.cover, data.coverAlt)) {
      ctx.addIssue({ code: 'custom', message });
    }
  });

export type StrictFrontmatter = z.infer<typeof frontmatterStrictSchema>;
