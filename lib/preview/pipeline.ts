/**
 * Version-locked browser MDX pipeline for `/preview`.
 *
 * The consistency spec fails on any drift between these constants,
 * `package.json`, and the installed `node_modules` copies.
 */

import { run } from '@mdx-js/mdx';
import { serialize } from 'next-mdx-remote/serialize';
import * as jsxDevRuntime from 'react/jsx-dev-runtime';
import * as jsxRuntime from 'react/jsx-runtime';
import { articleMdxOptions } from '../article-mdx-options';
import { readingMinutes } from '../reading-minutes';

export const PREVIEW_MDX_PIPELINE = {
  mdx: '3.1.1',
  remarkGfm: '4.0.1',
  rehypeSlug: '6.0.0'
} as const;

/** Component names the MDX scope must provide — mirrors `mdxComponents` keys. */
export const PREVIEW_COMPONENT_NAMES = ['Figure', 'ComparisonFigure', 'Callout', 'Model3D', 'a', 'table'] as const;

export type PreviewMdxModule = {
  readingMinutes: number;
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
  const { compiledSource } = await serialize(body, { mdxOptions: articleMdxOptions }, true);
  const runtime = process.env.NODE_ENV === 'production' ? jsxRuntime : jsxDevRuntime;
  const file = await run(compiledSource, runtime);
  return { default: file.default as PreviewMdxModule['default'], readingMinutes: readingMinutes(body) };
}
