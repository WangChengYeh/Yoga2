// A slow door left behind (flow/play-levels.js): its download line is not the next level's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow, wall } from './helpers/level-flow.js';
import { readFileSync } from 'node:fs';

test('issue 1981: she gives up on a slow level; the next one is not shown its download', async () => {
  const els = new Map(), make = id => ({ id, textContent: '', hidden: false, style: {}, dataset: {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, removeEventListener() {}, replaceChildren() {}, append() {},
    classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [], getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }) });
  const ids = new Set(['level-panel', 'level-status', 'level-buttons', 'level-title']);
  const document = { getElementById: id => { if (!ids.has(id)) return null; if (!els.has(id)) els.set(id, make(id)); return els.get(id); }, querySelector: () => null, querySelectorAll: () => [], createElement: () => make('new'), addEventListener() {}, removeEventListener() {},
    documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, addEventListener() {}, removeEventListener() {} } };
  const slow = new Set(), never = new Promise(() => {}), t = levelFlow({ document, venue: () => ({ default: { build: () => slow.size ? never : Promise.resolve(wall) } }) });
  try {
    const panel = document.getElementById('level-panel');
    slow.add(1); t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'street-1' });
    assert.ok(await t.until(() => !panel.hidden && panel.dataset.phase === 'enter', 9000), 'the slow door says it is loading');
    t.flow.dispatch({ type: 'map' }); slow.clear(); assert.equal(panel.dataset.phase, 'map', 'on the map: the list for a keyboard, not a level');
    t.flow.dispatch({ type: 'go', id: 'gym-1' }); await t.until(() => false, 300);
    assert.equal(panel.hidden, true, 'nothing about the first one');
  } finally { t.end(); }
});

test('issue 2150: at the door, while its code loads, no code file is named, but to who has 開發者選項 on', () => {
  const src = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8').match(/const loadingText = (\(\) => \{[\s\S]+?\n  \});/)[1], dev = { checked: false };
  const was = performance.getEntriesByType; performance.getEntriesByType = type => (type === 'resource' ? [{ name: 'https://x.test/src/shows/tower.js?v=1' }] : []);
  try {
    const text = new Function('enterTimes', 'prefetch', 'loader', 'slow', 'loading', 'el', 'document', `return ${src};`)({ t0: performance.now() - 4000 }, { state: () => null }, { entering: { code: { venue: {}, show: null } } }, false, { total: 0, done: 0 }, (d, id) => (id === 'developer-toggle' ? dev : null), {});
    assert.equal(text(), '載入程式中… 場地✓ 表演…（4 秒）'); dev.checked = true; assert.match(text(), /\n最後到的：shows\/tower\.js$/);
  } finally { performance.getEntriesByType = was; }
});
