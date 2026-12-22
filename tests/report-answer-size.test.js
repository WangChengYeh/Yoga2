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

// issue 1599 (the Android full test, a 360 px phone): under 372 px the whole top bar was zoomed to .93 (.83 under 345), so
// its buttons were 41 px. Only the scores get smaller there; nothing zooms the buttons.
test('issue 1599: on a narrow phone only the scores shrink, the top bar\'s buttons stay 44 px', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.studio-top\s*\{[^}]*zoom/, 'the top bar itself is not zoomed');
  assert.doesNotMatch(css, /\.studio-actions[^{]*\{[^}]*zoom/, 'nor its buttons');
  assert.match(css, /max-width:345px\)\{body\.practice-fullscreen \.studio-top \.pose-digits\{zoom:\.5\}/);
});

// issue 1753: 367 of 522 CHANGELOG headings had no date (all after 0.19.1); CLAUDE.md asks for 「## vX.Y.Z（日期）」.
test('issue 1753: every 0.19 CHANGELOG heading carries its date, and release.sh asks for it', () => {
  const log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  const heads = log.match(/^## v0\.19\.\d+.*$/gm); assert.ok(heads.length > 100);
  for (const h of heads) assert.match(h, /^## v0\.19\.\d+（20\d\d-\d\d-\d\d）$/, h);
  assert.match(readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8'), /\^## v\$VERSION（20/);
});

test('issue 1787: on a phone 345 px wide or less the score labels are hidden from sight (6 px is unreadable), kept for screen readers', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = [...css.matchAll(/@media\(orientation:portrait\) and \(max-width:345px\)\{([^@]*)\}/g)].map(m => m[1]).join('');
  assert.match(rule, /\.pose-digits\{zoom:\.5\}/);
  assert.match(rule, /\.pose-digit small\{[^}]*clip-path:inset\(50%\)/, 'the label is out of sight, not display:none');
  assert.doesNotMatch(rule, /\.pose-digit small\{[^}]*display:none/);
});
