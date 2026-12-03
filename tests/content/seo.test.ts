import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JsonLd } from '../../lib/seo';

test('JSON-LD keeps closing tags inside the JSON script and preserves the headline', () => {
  const data = { headline: 'A literal </script> in a title' };
  const html = renderToStaticMarkup(createElement(JsonLd, { data }));
  const prefix = '<script type="application/ld+json">';
  const suffix = '</script>';
  assert.ok(html.startsWith(prefix) && html.endsWith(suffix));
  const json = html.slice(prefix.length, -suffix.length);
  assert.doesNotMatch(json, /</);
  assert.deepEqual(JSON.parse(json), data);
});
