import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileMDX } from 'next-mdx-remote/rsc';
import { articleMdxOptions } from '../../lib/article-mdx-options';
import { compilePreviewBody } from '../../lib/preview/pipeline';

test('preview filters expressions and module statements like production MDX', async () => {
  const components = { Example: (props: Record<string, unknown>) => JSON.stringify(props) };
  const sources = [
    ['# Kept', '', '{1 + 2}', '', 'Count: {5 + 7}.', '', '<Example literal="yes" value={7} {...{ spread: true }} />'].join('\n'),
    "import Example from 'unused-example'\nexport const count = 5\n\n# [Kept](/example)"
  ];
  for (const source of sources) {
    const production = await compileMDX({ source, components, options: { mdxOptions: articleMdxOptions } });
    const preview = await compilePreviewBody(source);
    const html = renderToStaticMarkup(createElement(preview.default, { components }));
    assert.match(html, /<h1[^>]*>Kept<\/h1>/);
    assert.equal(html, renderToStaticMarkup(production.content));
  }
});
