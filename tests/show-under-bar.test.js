// A show's camera over the bar: what the bar covers is no part of the picture (coach/show/player.js keepBig).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowPlayer } from '../src/coach/show/player.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { captureRest } from '../src/coach/show/show-rig.js';
import wrestle from '../src/shows/wrestle.js';

function skeleton() {
  const root = new THREE.Group(), stage = new THREE.Group(); stage.add(root);
  const bone = (name, parent, at) => { const b = new THREE.Bone(); b.name = name; b.position.set(...at); (parent || root).add(b); return b; };
  const hips = bone('Hips', null, [0, 1, 0]), s2 = bone('Spine2', bone('Spine1', bone('Spine', hips, [0, .1, 0]), [0, .1, 0]), [0, .1, 0]);
  bone('Head', bone('Neck', s2, [0, .2, 0]), [0, .1, 0]);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const arm = bone(`${side}Arm`, bone(`${side}Shoulder`, s2, [sx * .05, .15, 0]), [sx * .1, 0, 0]);
    bone(`${side}Hand`, bone(`${side}ForeArm`, arm, [sx * .1, -.2, 0]), [sx * .1, -.2, 0]);
    const foot = bone(`${side}Foot`, bone(`${side}Leg`, bone(`${side}UpLeg`, hips, [sx * .1, 0, 0]), [0, -.45, 0]), [0, -.45, 0]); bone(`${side}ToeBase`, foot, [0, -.05, .12]);
  }
  return { root, stage };
}
/** One frame of a show on a canvas this big, its bar this high: where her head and her feet are on it (−1 bottom, 1 top), and what else is asked. */
async function shown(t, show, { width, height, bar, at = 0, leaves = false }) {
  let clock = 1000; const mock = t.mock.method(performance, 'now', () => clock);
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const { root, stage } = skeleton(), scene = new THREE.Scene(); scene.add(stage);
  const controls = { target: new THREE.Vector3(), update() {} }, camera = new THREE.PerspectiveCamera(40, width / height, .1, 50), nothing = { set() {}, hide() {}, show() {}, node: () => null };
  const slots = new Proxy({ covers: () => bar, cardBeside: () => 0 }, { get: (o, k) => o[k] || nothing }), picture = { canvas: { clientWidth: width, clientHeight: height }, prepare: async () => {}, drawOnePixel() {} };
  const hall = { group: new THREE.Group(), mat: { x: 0, z: 0 } }; let built; const theShow = { id: show.id, seconds: show.seconds, build: async (kit) => (built = await show.build(kit)) };
  const player = createShowPlayer({ document: globalThis.document, scene, camera, controls, picture, slots, stageCamera: createStageCamera({ camera, controls }), getCoach: () => ({ model: root, stage, rest: captureRest(root) }), show: () => theShow, venue: () => leaves ? hall : null, practiceView: () => ({ pos: new THREE.Vector3(0, .9, 11), target: new THREE.Vector3(0, .9, 0), fov: 12 }), onRuntime() {}, changed() {}, sayInTurn() {} });
  assert.equal(await player.start(() => true), true); player.frame(); if (at) { player.hold(at); player.frame(); }
  scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const on = (p) => p.project(camera), of = (name) => { let b; root.traverse((o) => { if (o.name === name) b = o; }); return on(b.getWorldPosition(new THREE.Vector3())); };
  const seen = { head: of('Head'), feet: ['LeftFoot', 'RightFoot'].map(of), foe: built.probe?.().foe && on(built.probe().foe.clone()) };
  if (leaves) { player.settleAt(player.leave()); player.step(); scene.updateMatrixWorld(true); camera.updateMatrixWorld(true); seen.next = { head: of('Head'), feet: ['LeftFoot', 'RightFoot'].map(of) }; for (let i = 0; i < 40; i++) { clock += 50; player.step(); } seen.view = camera.view?.enabled ? camera.view.offsetY : 0; seen.fov = camera.fov; } player.stop(); mock.mock.restore(); return seen;
}
const stands = (camera) => ({ id: 'x', seconds: 30, build: async () => ({ frame: () => ({ camera, caption: '', banner: '' }), dispose() {} }) });

test('issue 2150: her feet are over the bar in a show, on a phone lying down and on a computer', async (t) => {
  const low = stands({ pos: [0, 1.4, 4.2], look: [0, 1.55, 0], fov: 32 });
  for (const [width, height, bar] of [[844, 390, 75], [1280, 800, 96]]) {
    const { head, feet } = await shown(t, low, { width, height, bar }), edge = -1 + 2 * bar / height;
    for (const f of feet) assert.ok(f.y > edge, `${width}: a foot at ${f.y.toFixed(2)}, the bar up to ${edge.toFixed(2)}`); assert.ok(head.y < .95, String(head.y));
  }
});

test('issue 2150: where not all of her fits, her head does', async (t) => {
  const { head } = await shown(t, stands({ pos: [0, .9, 1.7], look: [0, .75, 0], fov: 40 }), { width: 390, height: 844, bar: 150 });
  assert.ok(head.y < .95 && head.y > 0, `her head at ${head.y.toFixed(2)}`);
});

test('issue 2150: 擂台摔角 on an upright phone: ROXY is in the picture while she kicks', async (t) => {
  for (let at = 7.8; at < 9.6; at += .3) { const { foe } = await shown(t, wrestle, { width: 390, height: 844, bar: 150, at }); assert.ok(Math.abs(foe.x) < 1 && Math.abs(foe.y) < 1 && foe.z < 1, `${at.toFixed(1)} s: ${foe.x.toFixed(2)}, ${foe.y.toFixed(2)}`); }
});

test('issue 2150: a shot that comes a little nearer than all of her does not make the picture leap (擂台摔角\'s 金臂勾, a phone lying down)', async (t) => {
  const seen = []; for (let z = 2.3; z > 1.4; z -= .02) seen.push((await shown(t, stands({ pos: [0, 1.35, z], look: [0, 1.4, 0], fov: 36 }), { width: 844, height: 390, bar: 76 })).head.y);
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i] - seen[i - 1]) < .08, `her head from ${seen[i - 1].toFixed(2)} to ${seen[i].toFixed(2)}`);
});

test('issue 2150: the show ends and the glide begins with the same picture, not one a quarter larger with her legs behind the bar', async (t) => {
  for (const [width, height, bar] of [[844, 390, 76], [390, 844, 146], [1280, 800, 76]]) {
    const { head, feet, next, view, fov } = await shown(t, stands({ pos: [0, 1.4, 4.2], look: [0, 1.2, 0], fov: 40 }), { width, height, bar, leaves: true });
    assert.ok(Math.abs(next.head.y - head.y) < .02 && Math.abs(next.feet[0].y - feet[0].y) < .02, `${width}: head ${head.y.toFixed(2)} > ${next.head.y.toFixed(2)}, foot ${feet[0].y.toFixed(2)} > ${next.feet[0].y.toFixed(2)}`);
    assert.equal(view, 0); assert.ok(Math.abs(fov - 12) < 1e-6, 'and ends at the lesson\'s');
  }
});

test('issue 2150: the glide goes on where it stood after a time without a frame, and evenly to a lesson that begins on hands and knees', async (t) => {
  let clock = 1000; const mock = t.mock.method(performance, 'now', () => clock); globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  for (const gap of [0, 2500]) {
    const { root, stage } = skeleton(), scene = new THREE.Scene(); scene.add(stage); const controls = { target: new THREE.Vector3(), update() {} }, camera = new THREE.PerspectiveCamera(40, 390 / 844, .1, 50), nothing = { set() {}, hide() {}, show() {}, node: () => null };
    const slots = new Proxy({ covers: () => 0, cardBeside: () => 0 }, { get: (o, k) => o[k] || nothing }), picture = { canvas: { clientWidth: 390, clientHeight: 844 }, prepare: async () => {}, drawOnePixel() {} }, hall = { group: new THREE.Group(), mat: { x: 0, z: 0 } }, theShow = stands({ pos: [0, 1.4, 4.2], look: [0, 1.2, 0], fov: 54 });
    const player = createShowPlayer({ document: globalThis.document, scene, camera, controls, picture, slots, stageCamera: createStageCamera({ camera, controls }), getCoach: () => ({ model: root, stage, rest: captureRest(root) }), show: () => theShow, venue: () => hall, practiceView: () => ({ pos: new THREE.Vector3(0, .4, 6), target: new THREE.Vector3(0, .4, 0), fov: 12 }), onRuntime() {}, changed() {}, sayInTurn() {} });
    await player.start(() => true); player.frame(); player.settleAt(player.leave()); root.getObjectByName('Hips').position.y = .5; root.getObjectByName('Spine').rotation.x = Math.PI / 2; root.updateMatrixWorld(true);
    let was = camera.fov, most = 1; for (let i = 0; i < 45; i++) { clock += 50 + (i === 10 ? gap : 0); player.step(); most = Math.max(most, was / camera.fov); was = camera.fov; }
    assert.ok(most < 1.25, `${gap} ms without a frame: the lens ${most.toFixed(2)} times nearer in one`); assert.ok(Math.abs(camera.fov - 12) < 1e-6); player.stop();
  }
  // A page that draws a frame every 1.2 s: the glide is over in seconds, not in a minute.
  { const at = clock, { root, stage } = skeleton(), scene = new THREE.Scene(); scene.add(stage); const camera = new THREE.PerspectiveCamera(40, .5, .1, 50), hall = { group: new THREE.Group(), mat: { x: 0, z: 0 } }, V = (...a) => new THREE.Vector3(...a);
    const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera: createStageCamera({ camera }), getCoach: () => null, show: () => null, venue: () => hall, practiceView: () => ({ pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }), onRuntime() {}, changed() {}, sayInTurn() {} });
    player.settleAt({ end: { x: 0, z: 0, heading: 0 }, stage, shot: { pos: V(0, 1.4, 4), target: V(0, 1.2, 0), fov: 40 } }); player.step(); while (camera.fov > 12.001 && clock - at < 60000) { clock += 1200; player.step(); } assert.ok(clock - at < 5000, `${clock - at} ms`); }
  mock.mock.restore();
});
