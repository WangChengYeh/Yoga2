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
