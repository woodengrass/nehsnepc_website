import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePreviewBody } from '../../lib/preview/pipeline';

test('registered blocks receive literal MDX props while executable expressions are removed', async () => {
  const { default: Content } = await compilePreviewBody(`
<Figure src={"/fixture.jpg"} alt={'Test photo'} width={800} height={600} caption={'Photo > caption'} />

<Model3D exposure={1.2} autoRotate={true} />

<Model3D exposure={-0.2} autoRotate={false} {...(() => { throw new Error('spread ran'); })()} />

{(() => { throw new Error('body expression ran'); })()}

<Callout title={(() => { throw new Error('prop ran'); })()} />
`);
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
