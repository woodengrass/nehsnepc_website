/**
 * Version-locked browser MDX pipeline for `/preview` (ADR-0006).
 *
 * MUST stay identical to the production render in
 * `app/tutorial/[slug]/page.tsx`:
 *   remarkPlugins: [remarkGfm]
 *   rehypePlugins: [rehypeSlug, [rehypeAutolinkHeadings, { behavior: 'wrap' }]]
 *
 * The versions below are the exact installed pins (see ADR-0006); the
 * consistency spec fails on any drift between these constants,
 * `package.json`, and the installed `node_modules` copies.
 */

import { run } from '@mdx-js/mdx';
import { serialize } from 'next-mdx-remote/serialize';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import * as jsxDevRuntime from 'react/jsx-dev-runtime';
import * as jsxRuntime from 'react/jsx-runtime';

export const PREVIEW_MDX_PIPELINE = {
  mdx: '3.1.1',
  remarkGfm: '4.0.1',
  rehypeSlug: '6.0.0',
  rehypeAutolinkHeadings: '7.1.0'
} as const;

/** Component names the MDX scope must provide — mirrors `mdxComponents` keys. */
export const PREVIEW_COMPONENT_NAMES = ['Figure', 'Callout', 'Model3D', 'a'] as const;

export type PreviewMdxModule = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: React.ComponentType<any>;
};

/**
 * Compile fetched MDX body in the browser with the production plugin set.
 * Frontmatter must already be stripped (see `parsePreviewMdx`).
 */
export async function compilePreviewBody(body: string): Promise<PreviewMdxModule> {
  // Use the serializer behind production's MDXRemote, including its
  // default removal of ESM and JS expressions before running the output.
  const { compiledSource } = await serialize(body, {
    mdxOptions: {
      remarkPlugins: [remarkGfm],
      rehypePlugins: [rehypeSlug, [rehypeAutolinkHeadings, { behavior: 'wrap' }]]
    }
  }, true);
  const runtime = process.env.NODE_ENV === 'production' ? jsxRuntime : jsxDevRuntime;
  const file = await run(compiledSource, runtime);
  return { default: file.default as PreviewMdxModule['default'] };
}
