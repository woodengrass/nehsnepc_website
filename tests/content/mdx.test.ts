import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as jsxDevRuntime from 'react/jsx-dev-runtime';
import * as jsxRuntime from 'react/jsx-runtime';
import { run } from '@mdx-js/mdx';
import { serialize } from 'next-mdx-remote/serialize';
import { compileMDX } from 'next-mdx-remote/rsc';
import { compilePreviewBody } from '../../lib/preview/pipeline';
import { articleMdxOptions } from '../../lib/article-mdx-options';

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

test('registered blocks receive literal MDX props while executable expressions are removed', async () => {
  const { compiledSource } = await serialize(`
<Figure src={"/fixture.jpg"} alt={'Test photo'} width={800} height={600} caption={'Photo > caption'} />

<Model3D exposure={1.2} autoRotate={true} />

<Model3D exposure={-0.2} autoRotate={false} {...(() => { throw new Error('spread ran'); })()} />

{(() => { throw new Error('body expression ran'); })()}

<Callout title={(() => { throw new Error('prop ran'); })()} />
`, { mdxOptions: articleMdxOptions }, true);
  const { default: Content } = await run(compiledSource, process.env.NODE_ENV === 'production' ? jsxRuntime : jsxDevRuntime);
  const figures: unknown[] = [];
  const models: unknown[] = [];
  const callouts: unknown[] = [];
  renderToStaticMarkup(createElement(Content, {
    components: {
      Figure: (props: unknown) => { figures.push(props); return null; },
      Model3D: (props: unknown) => { models.push(props); return null; },
      Callout: (props: unknown) => { callouts.push(props); return null; }
    }
  }));
  assert.deepEqual(figures, [{ src: '/fixture.jpg', alt: 'Test photo', width: 800, height: 600, caption: 'Photo > caption' }]);
  assert.deepEqual(models, [{ exposure: 1.2, autoRotate: true }, { exposure: -0.2, autoRotate: false }]);
  assert.deepEqual(callouts, [{}]);
});
