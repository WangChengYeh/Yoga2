import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 「回報這句」 in the 問教練 lines was put in the 35px label column (the line's grid has two columns, the button is the third
// child) and came out 35 × 109 px at phone size on 0.19.135 (Agent 3's check). It goes under the answer, 44px at least.
test('issue 1599: 「回報這句」 sits under the answer at a touch size, not in the label column', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = /\.voice-dialogue p>button\{([^}]*)\}/.exec(css)?.[1] || '';
  assert.match(rule, /grid-column:2/); assert.match(rule, /min-height:44px/); assert.match(rule, /min-width:44px/);
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /<p><span>教練<\/span><span id="voice-reply">[^<]*<\/span><button id="voice-reply-report"/);
});
