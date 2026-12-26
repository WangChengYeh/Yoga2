// A show left, whichever way, or left twice: the levels' flow and its show player, run (tests/helpers/level-flow.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { levelFlow, settle, her, standing, wall, front, showOn } from './helpers/level-flow.js';
import { createPause } from '../src/flow/pause.js';

test('issue 1875: left while it stands still, a show\'s lines are over before its pause is let go, whichever way she leaves it', async () => {
  for (const [how, leave] of Object.entries({ 跳過: t => t.flow.dispatch({ type: 'skip' }), 回地圖: t => t.flow.dispatch({ type: 'map', by: 'top-button' }), Tour: t => { void t.flow.tour(); } })) {
    const pause = createPause(), log = [], coach = her(); pause.register('lines', { pause() {}, resume() { log.push('goes on'); } });
    const t = levelFlow({ pause, show: standing(), getCoach: () => coach, venue: () => ({ default: { build: async () => wall } }), voice: { pause: () => true, resume() {}, over: () => log.push(`over, ${pause.reasons}`) } }); try {
      await showOn(t); pause.hold('show-button'); leave(t); await settle(); assert.deepEqual(log, ['over, show-button', 'goes on'], how); assert.deepEqual(pause.reasons, []); t.flow.stopTour();
      assert.ok(await t.until(() => t.flow.state.phase !== 'show')); assert.equal(log.length, 2, 'once');
    } finally { t.end(); }
  }
  assert.match(readFileSync('src/app.js', 'utf8'), /over: \(\) => voicePanel\?\.linesOver\(\)/);
});

test('issue 1877: Tour or Yoga chosen while the camera glides from a show to the mat: she is let out of the level first, and the town and the hall have their own lenses', async () => {
  for (const which of ['tour', 'yoga']) {
    const coach = her(), t = levelFlow({ show: standing(), getCoach: () => coach, practiceView: () => front, venue: () => ({ default: { build: async () => ({ ...wall, group: new THREE.Group() }) } }) }); try {
      await showOn(t); t.flow.dispatch({ type: 'skip' }); assert.equal(t.flow.state.phase, 'lesson'); t.step(.05); assert.ok(t.camera.fov > 20, `on its way (${t.camera.fov})`);
      void t.flow[which](); await settle(100); assert.equal(t.play.active(), false, 'not the town over the level she is still in');
      assert.ok(await t.until(() => t.play.active())); assert.equal(t.camera.fov, 35, 'the town\'s lens'); const at = t.play.state; assert.deepEqual([at.x, at.z], [24.6, -6.2], 'before 第 9 關\'s door');
      t.flow.stopTour(); await t.until(() => false, 700); t.flow.dispatch({ type: 'go', id: 'hall-1' }); assert.ok(Math.abs(t.camera.fov - 12) < 1e-6, `the hall's lens: ${t.camera.fov}`);
    } finally { t.end(); }
  }
});

test('issue 1876: out by 回地圖 from the result screen, the button turns to 進入瑜伽館 with nothing else pressed', async () => {
  const button = { textContent: '', attrs: {}, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, f) { this[type] = f; } };
  const document = { getElementById: id => (id === 'play-mode' ? button : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} }, defaultView: { innerWidth: 390, innerHeight: 844, navigator: {} } };
  const t = levelFlow({ document }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'beach-1' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' });
    assert.ok(await t.until(() => t.flow.state.phase === 'lesson', 5000), t.flow.state.phase); t.flow.dispatch({ type: 'lesson-done' }); assert.equal(t.flow.state.phase, 'result'); await t.until(() => false, 300);
    button.click(); assert.ok(await t.until(() => t.play.active())); await t.until(() => button.textContent === '進入瑜伽館', 60000); // a loaded machine takes 4 to 9 s of the test's own time (issue 1975)
    assert.equal(button.textContent, '進入瑜伽館', 'the web full tests of 0.20.9 and 0.20.13 found 回地圖 at 第 4 關');
  } finally { t.end(); }
});

test('issue 1876: the way out draws the top button as it ends (she stands in the street)', () => {
  assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /const id = way\.end\(\); render\(\);/);
});

test('issue 1876: a way out cut off in its dark by a newer step is ended by that step, out of the same level\'s door', async () => {
  const { createWayOut } = await import('../src/flow/way-out.js'), way = createWayOut();
  assert.equal(way.begin('stadium-1'), 'stadium-1'); assert.equal(way.begin(undefined), 'stadium-1', 'the newer step: still out of 第 4 關');
  assert.equal(way.out, true); way.end(); assert.equal(way.out, false); assert.equal(way.begin(undefined), null, 'a new one has no level of the old');
  assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /if \(before\.phase !== 'map' \|\| way\.out\)/);
});

test('issue 1877: the lesson over while the camera still glides to the mat (its end pulled to at once, a slow phone): the result has its own lens and keeps it, and the hall its own after', async () => {
  const coach = her(), t = levelFlow({ show: standing(), getCoach: () => coach, practiceView: () => front, venue: () => ({ default: { build: async () => ({ ...wall, group: new THREE.Group() }) } }) }); try {
    await showOn(t); t.flow.dispatch({ type: 'skip' }); assert.equal(t.flow.state.phase, 'lesson'); t.step(.05); assert.ok(t.camera.fov > 20, `on its way (${t.camera.fov})`);
    t.flow.dispatch({ type: 'lesson-done' }); assert.equal(t.flow.state.phase, 'result'); for (let i = 0; i < 30; i++) { t.step(.05); await settle(20); } assert.equal(t.camera.fov, 35, 'the result\'s lens');
    t.flow.dispatch({ type: 'map' }); assert.ok(await t.until(() => t.flow.state.phase === 'map' && t.play.active() && !t.flow.leaving())); assert.equal(t.camera.fov, 35, 'the town\'s'); await t.until(() => false, 700); t.flow.dispatch({ type: 'go', id: 'hall-1' }); assert.ok(Math.abs(t.camera.fov - 12) < 1e-6, `the hall's: ${t.camera.fov}`);
  } finally { t.end(); }
});
