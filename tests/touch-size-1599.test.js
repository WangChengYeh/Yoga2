// issue 1599 (reopened): the full-screen view buttons were about 30 px and three greys were under 4.5:1 at 11–13 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const lum = h => { const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
test('issue 1599: the view buttons and the menu\'s buttons are at least 44 px; the three light greys are gone', () => {
  assert.match(css, /body\.practice-fullscreen \.view-tools button,body\.practice-fullscreen #practice-settings-content :is\(button,select,label\.avatar-file-pick\)\{min-height:44px\}/);
  for (const grey of ['6a7f72', '6a7e70', '637a6c']) assert.doesNotMatch(css + html, new RegExp(`#${grey}`, 'i'), grey);
  assert.ok((lum('fafbf9') + .05) / (lum('52665b') + .05) >= 4.5, 'the grey used on the page\'s light ground');
});
