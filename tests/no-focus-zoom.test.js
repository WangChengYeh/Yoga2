import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 336: on iPhone, typing the report line zoomed the page (visualViewport scale 1.05, offsetTop
// 383) and the top buttons went off-screen. No auto zoom: text boxes at 16px and maximum-scale=1.
test('issue 336: the page does not zoom when a text box is focused', () => {
  for (const file of ['../index.html', '../src/index.html']) {
    const meta = readFileSync(new URL(file, import.meta.url), 'utf8').match(/name="viewport" content="([^"]+)"/)[1];
    assert.match(meta, /maximum-scale=1/, file);
  }
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /textarea,select\{font-size:max\(16px,1em\)\}/);
});
