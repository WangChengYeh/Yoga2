// Into a show and out of it to the mat: a pause before its first tap, her turn to the front (the levels' flow and its show player, run: tests/helpers/level-flow.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { levelFlow, settle, her, standing, wall, front, showOn } from './helpers/level-flow.js';
import { createPause } from '../src/flow/pause.js';

// 「暫停」 said while it waits for the first tap (issue 337): the tap, or 「繼續」, began it and the pause stayed: it froze at its end.
test('issue 1880: a show paused before its first tap begins with the tap and ends by itself; begun behind the open menu it waits for it', async () => {
  const was = globalThis.Audio; globalThis.Audio = class {}; const sound = { tapped: false, context: 'suspended', ran: false, prepare: async () => {}, play: () => ({ currentTime: 0, pause() {}, play: async () => {}, removeAttribute() {} }), stop() {} };
  try {
    for (const begin of ['繼續', 'menu']) {
      const pause = createPause(), coach = her(), t = levelFlow({ pause, sound, show: standing({ seconds: 2, assets: { audio: true } }), getCoach: () => coach, practiceView: () => front, venue: () => ({ default: { build: async () => ({ ...wall, group: new THREE.Group() }) } }) }); try {
        pause.register('levels', { pause: () => t.flow.pause(), resume: () => t.flow.resume() });
        await showOn(t); assert.equal(t.flow.showWaitsForTap, true); assert.match(t.flow.command({ name: 'show_pause' }), /先停在這裡/); assert.equal(pause.paused, true); await settle(2000);
        if (begin === 'menu') pause.hold('menu');
        assert.equal(t.flow.command({ name: 'show_resume' }), '好，開始。'); assert.equal(t.flow.showWaitsForTap, false); assert.deepEqual(pause.reasons, begin === 'menu' ? ['menu'] : []);
        if (begin === 'menu') { await t.until(() => false, 1500); assert.ok(t.flow.showTime < .5, `it stands behind the menu (${t.flow.showTime} s)`); pause.release('menu'); }
        const from = performance.now(); assert.ok(await t.until(() => t.flow.state.phase === 'lesson'), 'it ends and the lesson comes'); const took = performance.now() - from; assert.ok(took > 1200 && took < 3400, `its own 2 s, not the pause's time on top (${took | 0} ms)`);
      } finally { t.end(); }
    }
  } finally { globalThis.Audio = was; }
});

test('issue 1880: out of a show she turns on the spot from the way she faced; the person\'s touch ends the camera\'s glide, not her turn', async () => {
  const coach = her(), t = levelFlow({ show: standing({}, Math.PI * .75), getCoach: () => coach, practiceView: () => front, venue: () => ({ default: { build: async () => wall } }) }); try {
    await showOn(t); t.step(.05); t.flow.dispatch({ type: 'skip' }); assert.ok(Math.abs(t.flow.turnLeft - Math.PI * .75) < .1, `as the show left her: ${t.flow.turnLeft}`);
    await settle(300); const mid = t.flow.turnLeft; assert.ok(mid > .3 && mid < 2.2, `on her way round: ${mid}`); t.flow.endGlide(); assert.ok(t.flow.turnLeft > .2, 'a touch moves the camera, not her');
    for (let i = 0; i < 24; i++) { await settle(50); t.flow.turnLeft; } assert.equal(t.flow.turnLeft, 0);
  } finally { t.end(); }
  // app.js poses her in the lesson: its own turn, and what is left of this one, in one number.
  assert.match(readFileSync('src/app.js', 'utf8'), /toFront = levels\?\.turnLeft \|\| 0; turn \+= toFront;[^\n]*\n[^\n]*\n\s*onFloor = [^\n]*if \(coachStage && !playMode\?\.active\(\)\) placeStage\(coachStage, turn, onFloor\);/);
});
