import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 336: on iPhone, typing the report line zoomed the page (visualViewport scale 1.05, offsetTop
// 383) and the top buttons went off-screen. No auto zoom: text boxes at 16px or more (Safari zooms only for a smaller
// one). Since #1598 the page may be zoomed by the reader (no maximum-scale), so the 16px alone keeps 336 away.
test('issue 336: the page does not zoom when a text box is focused (16px boxes); the reader may still zoom (#1598)', () => {
  for (const file of ['../src/index.html']) {
    const meta = readFileSync(new URL(file, import.meta.url), 'utf8').match(/name="viewport" content="([^"]+)"/)[1];
    assert.doesNotMatch(meta, /maximum-scale|user-scalable=no/, file);
  }
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /textarea,select\{font-size:max\(16px,1em\)\}/);
});
