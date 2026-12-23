// A slow door left behind (flow/play-levels.js): its download line is not the next level's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow, wall } from './helpers/level-flow.js';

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
    assert.ok(await t.until(() => !panel.hidden, 9000), 'the slow door says it is loading');
    t.flow.dispatch({ type: 'map' }); slow.clear(); assert.equal(panel.hidden, true);
    t.flow.dispatch({ type: 'go', id: 'gym-1' }); await t.until(() => false, 300);
    assert.equal(panel.hidden, true, 'nothing about the first one');
  } finally { t.end(); }
});
