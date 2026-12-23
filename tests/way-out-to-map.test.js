// Out to the map (回地圖, the top button, said twice): one way out, run (tests/helpers/level-flow.js). Leaving a show in the other ways: tests/leaving-a-show.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow, settle, her } from './helpers/level-flow.js';

test('issue 1876: 回地圖 pressed twice: once out, before that level\'s door; not on to the 瑜伽館. The button says 回地圖 until she is out', async () => {
  const button = { textContent: '', attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, f) { this[type] = f; } };
  const document = { getElementById: id => (id === 'play-mode' ? button : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  const t = levelFlow({ document }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' });
    button.click(); await settle(120); assert.equal(button.textContent, '回地圖', 'the screen darkens'); button.click();
    assert.ok(await t.until(() => t.play.active())); button.click(); /* she is in the street, the picture still coming */
    assert.ok(await t.until(() => button.textContent === '進入瑜伽館')); await t.until(() => false, 900);
    const at = t.play.state; assert.deepEqual([at.x, at.z, at.doing], [24.6, -6.2, null], 'she stands there'); assert.equal(t.play.active(), true);
    button.click(); assert.ok(await t.until(() => t.play.state.doing, 1500), 'then it is 進入瑜伽館, and she goes');
  } finally { t.end(); }
});

test('issue 1912: 回地圖 pressed while she walks out toward another level: the map, as when said', async () => {
  const button = { textContent: '', attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, f) { this[type] = f; } };
  const document = { getElementById: id => (id === 'play-mode' ? button : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844 } };
  const t = levelFlow({ document }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' });
    button.click(); await settle(50); const said = t.flow.command({ name: 'go_level', arguments: { id: 'robots' } }); /* on her way out, a level asked for */ assert.match(said, /走去/); button.click();
    assert.ok(await t.until(() => t.play.active() && t.play.state.shot === 'town')); await t.until(() => false, 900);
    const at = t.play.state; assert.deepEqual([at.x, at.z, at.doing], [24.6, -6.2, null], 'she stands before the door she came out by');
  } finally { t.end(); }
});

test('issue 1876: the map asked for again on the way out: the way out goes on', async () => {
  const t = levelFlow(); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show'));
    t.flow.dispatch({ type: 'map', by: 'top-button' }); await settle(50); assert.equal(t.flow.dispatch({ type: 'map', by: 'tour' }), false);
    assert.ok(await t.until(() => t.play.state.shot === 'town'), 'she came out'); assert.equal(t.play.state.x, 24.6);
  } finally { t.end(); }
});

test('issue 1876: out by 回地圖 once, the button turns to 進入瑜伽館 when she stands in the street, with nothing else pressed', async () => {
  const button = { textContent: '', attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, f) { this[type] = f; } };
  const document = { getElementById: id => (id === 'play-mode' ? button : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  const t = levelFlow({ document }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' });
    button.click(); assert.ok(await t.until(() => t.play.active())); await t.until(() => false, 1500);
    assert.equal(button.textContent, '進入瑜伽館', 'out: the button is the town\'s (the web full test of 0.20.9 found 回地圖 at 第 4 關)');
  } finally { t.end(); }
});
