import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileMDX } from 'next-mdx-remote/rsc';
import { articleMdxOptions } from '../../lib/article-mdx-options';
import { compilePreviewBody } from '../../lib/preview/pipeline';

for (const renderer of ['published', 'preview']) {
  test(`${renderer} headings keep formatted text without links in JSX and Markdown`, async () => {
    const source = '<h2><em><a href="/lens">Light</a></em></h2>\n\n### [Shade](/shade)\n\n[Body](/body)';
    const content = renderer === 'published'
      ? (await compileMDX({ source, options: { mdxOptions: articleMdxOptions } })).content
      : createElement((await compilePreviewBody(source)).default);
    const html = renderToStaticMarkup(content);
    assert.match(html, /<h2><em>Light<\/em><\/h2>/);
    assert.match(html, /<h3[^>]*>Shade<\/h3>/);
    assert.match(html, /<a href="\/body">Body<\/a>/);
  });
}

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
