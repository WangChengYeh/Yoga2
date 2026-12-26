// For who sees or hears less (issue 2443): the words on what can be won stand out from their card, a waiting ring does not turn with 減少動態,
// a screen reader is not told each second of a wait, and it calls the coach what any coach is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLevelPanel } from '../src/flow/level-panel.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), css = read('src/style.css');
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('issue 2443: the words on what can be won, won or not, are 4.5 to 1 against their card', () => {
  for (const rule of ['.choice-item', '.choice-item[data-won="1"]']) {
    const body = css.split(rule + '{')[1].split('}')[0], [ink, card] = ['color', 'background'].map((k) => body.match(new RegExp(`(?:^|;)${k}:(#[0-9a-f]{6})`))[1]);
    assert.ok(contrast(ink, card) >= 4.5, `${rule}: ${contrast(ink, card).toFixed(2)}`); assert.doesNotMatch(body, /opacity/, 'nothing makes them fainter');
  }
});
test('issue 2443: with 減少動態 a waiting ring fades and comes back, and does not turn', () => {
  const rule = css.match(/\.spinner,\.level-fade\.dark::after\{([^}]*)\}/)[1]; assert.match(rule, /animation-name:still-working!important/);
  assert.doesNotMatch(css.match(/@keyframes still-working\{(.*)\}\n?/)[1], /transform|rotate/);
});
test('issue 2443: waiting at a level\'s door, the seconds are shown and not read out one by one', () => {
  const make = () => ({ textContent: '', style: {}, dataset: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener() {}, replaceChildren() {}, append() {}, getClientRects: () => [] });
  const els = {}, document = { getElementById: (id) => (els[id] ||= make()), querySelector: () => null, querySelectorAll: () => [], createElement: make, documentElement: { dataset: {} } };
  let at = { phase: 'enter', waiting: true, here: { number: 3, name: '海邊' }, inLevel: true, loadingText: '下載場地中…（3 秒）' };
  const ui = createLevelPanel({ document, look: () => at, act: {}, slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} }, scores: { when() {}, refresh() {} } } });
  ui.render(); assert.equal(els['level-status'].textContent, '下載場地中…（3 秒）'); assert.equal(els['level-status'].attrs['aria-live'], 'off'); assert.equal(els['level-title'].textContent, '第 3 關 · 海邊');
  at = { ...at, phase: 'to-mat', waiting: false }; ui.render(); assert.equal(els['level-status'].attrs['aria-live'], 'polite', 'what comes after is read again');
});
test('issue 2443: the picture of the coach is named for any coach', () => {
  for (const page of ['index.html', 'src/index.html']) assert.match(read(page), /id="viewport" role="img" aria-label="3D 教練；/);
});
