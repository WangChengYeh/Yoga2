// The camera on her, asked for in words or numbers, in every place alike (issue 2477, the AI that works the app): held-shot.js and stageCamera.hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera, createAim } from '../src/devices/stage-camera/index.js';
import { createHeldShot } from '../src/devices/stage-camera/held-shot.js';
import { createRemoteCommands, REMOTE_TOOLS } from '../src/flow/remote-commands.js';

const place = (fov = 35, aspect = .46) => {
  const camera = new THREE.PerspectiveCamera(fov, aspect, .1, 400), stage = createStageCamera({ camera, controls: createAim(camera) }), her = { eyes: { x: 3, y: 1.55, z: -4 }, heading: Math.PI / 2 };
  stage.subject = () => her; stage.scene('one'); const own = () => ({ pos: [her.eyes.x, 5, her.eyes.z + 9], target: [her.eyes.x, .9, her.eyes.z] });
  const frame = (shot = own()) => { stage.stand(stage.laid(shot, [her.eyes.x, her.eyes.y, her.eyes.z])); camera.updateMatrixWorld(true); }; frame();
  return { stage, camera, her, frame, own, seen: (dy = 0) => new THREE.Vector3(her.eyes.x, her.eyes.y + dy, her.eyes.z).project(camera) };
};
const now = { still: true };

test('issue 2477: a close-up is level with her eyes, before her face, her face in the middle, whatever shot and lens the place has', () => {
  for (const [fov, aspect] of [[12, .46], [35, .46], [80, .46], [35, 1.8]]) {
    const p = place(fov, aspect); assert.equal(p.stage.hold({ name: 'closeup' }, now), true); p.frame(); const v = p.stage.round;
    assert.deepEqual([v.turn, v.up, v.held], [0, 0, true], `${fov}`); const eyes = p.seen(), chin = p.seen(-.13), top = p.seen(.14);
    assert.ok(Math.abs(eyes.x) < .02 && Math.abs((chin.y + top.y) / 2) < .25, `${fov}: her face is in the middle`); assert.ok(top.y < 1 && chin.y > -1 && top.y - chin.y > .5, `${fov}: large, and whole`); assert.ok(v.lens <= 35 && v.distance > .6, 'not through a wide lens');
  }
});

test('issue 2477: it goes with her as she walks and turns, holds over a show\'s cuts, and a new scene, a double tap or reset gives the program\'s own back', () => {
  const p = place(60); p.stage.hold({ turn: 40, up: 20, distance: 5 }, now); p.frame(); assert.deepEqual([p.stage.round.turn, p.stage.round.up], [40, 20]);
  p.her.eyes.x = -7; p.her.heading = -1; p.frame({ pos: [0, 1, 30], target: [0, 1, 0] }); assert.deepEqual([p.stage.round.turn, p.stage.round.up], [40, 20], 'another cut, another place');
  p.stage.hold({ up: -10 }, now); p.frame(); assert.deepEqual([p.stage.round.turn, p.stage.round.up], [40, -10], 'what is not said stays'); p.stage.hold({ turnBy: 30 }, now); p.frame(); assert.equal(p.stage.round.turn, 70);
  const far = p.stage.round.distance; p.stage.hold({ closer: 2 }, now); p.frame(); assert.ok(Math.abs(p.stage.round.distance - far / 2) < .02);
  p.stage.person.add({ turnDeg: 25 }); p.frame(); assert.equal(p.stage.round.turn, 95, 'the person\'s fingers go on from it');
  for (const back of [() => p.stage.person.reset(), () => p.stage.scene('another'), () => p.stage.person.set({ zoom: 1 })]) { p.stage.hold({ name: 'back' }, now); assert.ok(p.stage.person.held); back(); assert.equal(p.stage.person.held, null); p.frame(); assert.ok(Math.abs(p.camera.position.y - 5) < 1e-6); }
});

test('issue 2477: it is on its way there, and a spin of hers does not swing it about', () => {
  let t = 0, faces = 0; const s = createHeldShot({ heading: () => faces, from: { az: 0, el: 0, r: 10 }, goal: { turn: 90, up: 0, distance: 2 }, fov: 35, now: () => t }), far = () => Math.hypot(...s.shot([0, 0, 0], 35).pos);
  assert.ok(Math.abs(far() - 10) < 1e-6); t = 300; const mid = far(); assert.ok(mid < 8 && mid > 3, `${mid}`); t = 600; assert.ok(Math.abs(far() - 2) < 1e-6);
  const at = () => { const { pos } = s.shot([0, 0, 0], 35); return Math.atan2(pos[0], pos[2]); }, was = at(); faces = 1; t += 16; assert.ok(Math.abs(at() - was) < .1, 'a frame later it has hardly moved'); t += 4000; assert.ok(Math.abs(at() - was - 1) < .01);
});

test('issue 2477: the AI has it in the hall, a level and the town, with the numbers back; from high over the town only the town', async () => {
  const p = place(), log = []; let inLevel = true;
  const c = createRemoteCommands({ ready: () => true, menu: { close() {} }, levels: () => ({ inLevel: () => inLevel }), town: () => ({ active: () => !inLevel, api: { call: (n, a) => { log.push([n, a.action]); return { ok: true }; } } }),
    look: { hold: what => { const done = p.stage.hold(what, now); p.frame(); return done; }, reset: () => { p.stage.person.reset(); p.frame(); }, now: () => p.stage.round, kitten: () => false } });
  const say = action => c.call('camera', { action });
  assert.equal((await say('closeup')).data.up, 0); assert.equal((await say('left')).data.turn, 90); assert.equal((await say('higher')).data.up, 15); assert.equal(Math.abs((await c.call('camera_to', { turn: 180 })).data.turn), 180); assert.equal((await say('reset')).data.held, false);
  assert.match((await say('overview')).error, /只在小鎮/); inLevel = false; assert.equal((await say('overview')).ok, true); assert.deepEqual(log, [['camera', 'overview']]);
  assert.equal(REMOTE_TOOLS.filter(t => t.name === 'camera').length, 1); for (const action of REMOTE_TOOLS.find(t => t.name === 'camera').inputSchema.properties.action.enum) assert.equal((await say(action)).ok, true, action);
});

test('issue 2477: farther from as far as the town goes stays there: how far it goes had become less, and each 「拉遠」 came nearer (Pixel 7, 0.20.89: 90, 88, 82 m up)', () => {
  const p = place(), high = () => ({ pos: [p.her.eyes.x, 90, p.her.eyes.z + 25], target: [p.her.eyes.x, 1.5, p.her.eyes.z] }), eyes = [p.her.eyes.x, p.her.eyes.y, p.her.eyes.z], far = [];
  for (const goes of [92, 85, 78, 70]) { p.stage.stand(p.stage.laid(high(), eyes, { far: goes })); far.push(p.stage.round.distance); p.stage.hold({ closer: .7 }, now); }
  p.stage.stand(p.stage.laid(high(), eyes, { far: 70 })); far.push(p.stage.round.distance); for (let i = 1; i < far.length; i++) assert.ok(far[i] >= far[i - 1] - .02, far.join(' '));
  p.stage.hold({ closer: 1 / .7 }, now); p.stage.stand(p.stage.laid(high(), eyes, { far: 70 })); assert.ok(p.stage.round.distance < far.at(-1) * .75, 'nearer is nearer');
});
