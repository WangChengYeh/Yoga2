// Issue 2253 (0.20.53, the levels' shows seen frame by frame): the camera glided from a show into its lesson, but her raised arms were at
// her sides one frame later. src/coach/show/arrive.js carries her whole body over; run here on Luna herself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { createArrival, BODY_MS } from '../src/coach/show/arrive.js';

const X = [1, 0, 0], Z = [0, 0, 1], POSES = {
  'arms up in a V, turned half away': [{ LeftArm: [[Z, 130]], RightArm: [[Z, -130]] }, 200], 'legs wide, a belt held high': [{ LeftArm: [[Z, 145]], RightArm: [[Z, -145]], LeftUpLeg: [[Z, 28]], RightUpLeg: [[Z, -28]] }, 0],
  'deep in a squat': [{ LeftUpLeg: [[X, -95]], RightUpLeg: [[X, -95]], LeftLeg: [[X, 110]], RightLeg: [[X, 110]], LeftArm: [[X, -80]], RightArm: [[X, -80]] }, 40],
};
const JOINTS = ['Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'LeftFoot', 'RightFoot', 'LeftLeg', 'Hips'];
for (const lesson of ['reach', 'y1-cat-cow']) test(`issue 2253: out of a show into ${lesson} no joint leaps, no foot goes into the floor, and the lesson's own pose is what is left`, async () => {
  const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model); const rest = captureRest(model), pose = prepareStandingCoach(model), rig = createShowRig({ model, stage, rest });
  const where = () => { stage.updateMatrixWorld(true); return JOINTS.map(n => rig.where(n)); }, most = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
  for (const [name, [p, yaw]] of Object.entries(POSES)) {
    rig.begin(); const Q = rig.compile({ it: p }); rig.lift(rig.stand(Q, 'it', 'it', 0, 0, 0, yaw)); const left = where(), hip = left.at(-1), heading = yaw * Math.PI / 180;
    const body = createArrival(model, heading); rig.end();
    const set = t => { body.off(); stage.position.set(0, 0, 0); stage.rotation.set(0, heading * (1 - t), 0); pose(.1 + t * .8, lesson); };
    const steps = 48, e = k => k * k * (3 - 2 * k); let was = null, floor = Infinity;
    for (let i = 0; i <= steps; i++) {
      set(i / steps); body.lay(e(i / steps), heading * (1 - i / steps)); const now = where();
      if (i === 0) assert.ok(most(now.map(v => v.clone().sub(now.at(-1))), left.map(v => v.clone().sub(hip))) < .02, `${name}: the first frame is the show's last`);
      else assert.ok(most(now, was) < .09, `${name}: ${(most(now, was) * 100).toFixed(1)} cm in one frame of 48 (${i})`);
      floor = Math.min(floor, now[4].y, now[5].y); was = now;
    }
    assert.ok(floor > -.01, `${name}: a foot ${(floor * 100).toFixed(1)} cm under the floor`);
    set(1); const own = where(), again = (set(1), where()); assert.ok(most(own, again) < 1e-6 && most(own, was) < .01, `${name}: the lesson's own pose`);
  }
});
test('issue 2253: the page lays it on each frame of the lesson, takes it off before the next, and not for one who asked for less motion', () => {
  const app = readFileSync('src/app.js', 'utf8'), player = readFileSync('src/coach/show/player.js', 'utf8'); assert.ok(BODY_MS >= 500 && BODY_MS <= 1000);
  assert.ok(app.indexOf('levels?.arriveOff();') < app.indexOf('levels?.arrive(toFront);') && app.indexOf('levels?.arriveOff();') > 0); assert.match(player, /if \(body && !reducedMotion\(\) && !shot\.eyes\) arriving = /);
  // The show ends inside a frame, after her pose was asked for: that frame is drawn too, and so is one more when the picture's size changes. Her bones stood as before the show in it.
  assert.match(app, /const show = levels\?\.drivesCoach\(\); levels\?\.update\(\); if \(show && !levels\.drivesCoach\(\) && pose && !playMode\?\.active\(\)\) poseLesson\(now\);/); assert.match(app, /else if \(pose && !playMode\?\.active\(\)\) poseLesson\(performance\.now\(\)\);/);
});
test('issue 2253: the frame a show ends in already has the lesson\'s sky and the town under the tower', () => {
  const levels = readFileSync('src/flow/play-levels.js', 'utf8'), mat = levels.slice(levels.indexOf("if (state.phase === 'to-mat')"), levels.indexOf("if (state.phase === 'choose') { playMode.aim"));
  const at = words => { const i = mat.indexOf(words); assert.ok(i > 0, words); return i; };
  assert.ok(at('dissolve.hold();') < at('player.leave()') && at('aroundHer();') < at('dissolve.fade();'), 'its picture is kept while the show stands, and fades over the lesson');
  assert.ok(at('player.leave()') < at('behind.show({ lesson: true })') && at('player.settleAt(last)') < at('aroundHer();'), 'after the venue was moved under her');
  assert.equal(levels.match(/venue\.update/g), null, 'one place does it (place-behind.js alive), for this frame and every other');
});

test('issue 2253: the show\'s last picture is drawn again, laid where the stage was, fades from the second frame on, and is gone with its memory', async () => {
  const { createDissolve, DISSOLVE_MS } = await import('../src/flow/dissolve.js'), done = [], frames = [], timers = [];
  const make = () => ({ style: {}, setAttribute() {}, heard: {}, addEventListener(n, f) { this.heard[n] = f; }, remove() { done.push('gone'); }, getContext: () => ({ drawImage: () => done.push('kept') }) });
  const canvas = { width: 780, height: 1688, getBoundingClientRect: () => ({ left: 0, top: 48, width: 390, height: 844 }), parentNode: { append: s => done.push(s) } };
  const d = createDissolve({ document: { createElement: make }, picture: { canvas, draw: () => done.push('drawn') }, scene: {}, camera: {}, frame: f => frames.push(f), later: (f, ms) => timers.push([f, ms]) });
  d.fade(); assert.equal(frames.length, 0, 'nothing kept, nothing fades');
  assert.equal(d.hold(), true); const sheet = done[2]; assert.deepEqual(done.slice(0, 2), ['drawn', 'kept'], 'drawn in the same breath: a canvas keeps no picture'); assert.deepEqual([sheet.width, sheet.height, sheet.style.left, sheet.style.top, sheet.style.width, sheet.style.height, sheet.style.pointerEvents], [780, 1688, '0px', '48px', '390px', '844px', 'none']);
  d.fade(); frames.shift()(); assert.equal(sheet.style.opacity, undefined); frames.shift()(); assert.equal(sheet.style.opacity, '0');
  sheet.heard.transitionend(); assert.equal(done.at(-1), 'gone'); assert.equal(sheet.width, 0); assert.ok(timers[0][1] > DISSOLVE_MS, 'and without that event (the app was left meanwhile) a clock does it');
  canvas.getBoundingClientRect = () => ({ width: 0, height: 0 }); assert.equal(d.hold(), false, 'no stage, no picture');
});
