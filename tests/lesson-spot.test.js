// Issue 971: a show skipped in the tower's glass lift: the lesson goes where the camera has room, also when there is glass before her in both places.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowPlayer } from '../src/coach/show/player.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';

function settle(roomOf) {
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const scene = new THREE.Scene(), place = new THREE.Group(), glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: .16 }), pane = (x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, .02), glass); m.position.set(x, 1.5, z); place.add(m); };
  pane(-5, 1); pane(0, 5); scene.add(place); // a lift at x = -5, its wall 1 m before her; a deck at 0, its railing 5 m before her
  const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera }), V = (...a) => new THREE.Vector3(...a);
  const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => ({ pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }), wayBack: () => roomOf(place.position.x), onRuntime() {}, changed() {}, sayInTurn() {} });
  player.settleAt({ end: { x: -5, z: 0, heading: 0 }, stage: new THREE.Group(), shot: { pos: V(0, 1.5, 4), target: V(0, 1, 0), fov: 40 } });
  return place.position.x;
}
test('glass before her in both: the lesson is where the camera can stand farther back', () => {
  assert.equal(Math.abs(settle(x => (x > 2 ? 2 : 12))), 0, 'on the deck'); // the place moved so that the lift is under her: x = 5
  assert.equal(settle(() => 12), 5, 'as much room where she is: she stays');
});

// 回地圖 within the 1.6 s after a show, while the camera still glides to the mat: the glide went on in the town (its lens 12° instead of
// 35°), and the lens it was at when she left was kept as the yoga hall's.
test('issue 1846: left in the middle of the glide to the mat: the lens and the mat are the lesson\'s at once, and nothing moves the camera after', () => {
  const V = (...a) => new THREE.Vector3(...a), scene = new THREE.Scene(), place = new THREE.Group(), mat = new THREE.Mesh(new THREE.BoxGeometry(.6, .01, 1.8)); mat.name = 'Yoga2PracticeMat'; scene.add(place, mat);
  const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera });
  const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => ({ pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }), onRuntime() {}, changed() {}, sayInTurn() {} });
  player.settleAt({ end: { x: 0, z: 0, heading: 0 }, stage: new THREE.Group(), shot: { pos: V(0, 1.5, 4), target: V(0, 1, 0), fov: 58 } });
  player.step(); assert.ok(camera.fov > 50, 'on its way'); assert.equal(player.busy, true); assert.ok(mat.scale.z < .5, 'the mat is opening');
  player.stop(); assert.equal(camera.fov, 12); assert.equal(mat.scale.z, 1); assert.equal(player.busy, false);
  stageCamera.fov = 35; stageCamera.project(); player.step(); assert.equal(camera.fov, 35, 'the town\'s lens stays');
});
test('issue 2150: the glide to the mat goes to where the lesson itself will stand the camera; her size goes evenly, never through a tiny one', (t) => {
  let at = 1000; t.mock.method(performance, 'now', () => at);
  const V = (...a) => new THREE.Vector3(...a), scene = new THREE.Scene(), place = new THREE.Group(); scene.add(place);
  const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera }), high = () => { camera.updateMatrixWorld(); const y = v => v.project(camera).y; return (y(V(0, 1.7, 0)) - y(V(0, 0, 0))) / 2; };
  let far = 11; const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => ({ pos: V(0, .9, 23.7), target: V(0, .9, 0), fov: 12 }), lessonView: () => ({ pos: V(0, .9, far), target: V(0, .9, 0), fov: 12, zoom: 1, shift: null }), onRuntime() {}, changed() {}, sayInTurn() {} });
  player.settleAt({ end: { x: 0, z: 0, heading: 0 }, stage: new THREE.Group(), shot: { pos: V(0, 1.5, 4), target: V(0, 1, 0), fov: 58 } });
  const sizes = []; for (let i = 0; i <= 40; i++) { player.step(); sizes.push(high()); at += 40; if (i === 20) far = 12; /* the person's camera window opens under way */ }
  const [from, to] = [sizes[0], sizes.at(-1)]; assert.ok(Math.abs(camera.position.z - 12) < 1e-6 && camera.fov === 12, 'at the lesson\'s own place');
  assert.ok(Math.min(...sizes) >= Math.min(from, to) - .01 && Math.max(...sizes) <= Math.max(from, to) + .06, sizes.map(s => s.toFixed(2)).join(' '));
  for (let i = 1; i < sizes.length; i++) assert.ok(Math.abs(sizes[i] - sizes[i - 1]) < .08, `no jump: ${sizes[i - 1].toFixed(2)} to ${sizes[i].toFixed(2)}`);
});
const glideFrom = (t, shot, view) => {
  let at = 1000; t.mock.method(performance, 'now', () => at);
  const scene = new THREE.Scene(), place = new THREE.Group(); scene.add(place); const camera = new THREE.PerspectiveCamera(12, .5, .1, 60), stageCamera = createStageCamera({ camera });
  const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => view, lessonView: () => ({ ...view, zoom: 1, shift: null }), onRuntime() {}, changed() {}, sayInTurn() {} });
  player.settleAt({ end: { x: 0, z: 0, heading: 0 }, stage: new THREE.Group(), shot }); const seen = [];
  for (let i = 0; i <= 40; i++) { player.step(); camera.updateMatrixWorld(); const p = new THREE.Vector3(0, 1, 0).project(camera); seen.push({ x: p.x, y: p.y, z: camera.position.z }); at += 40; } return seen;
};
test('issue 2150: a show that looked at something metres behind her: she stays in the picture all the way to the lesson', (t) => {
  const V = (...a) => new THREE.Vector3(...a), seen = glideFrom(t, { pos: V(3, 1.6, 3), target: V(-4, 1, -4), fov: 60 }, { pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 });
  assert.ok(seen.every(p => Math.abs(p.x) < .8 && Math.abs(p.y) < .8), seen.map(p => p.x.toFixed(2)).join(' '));
});
test('issue 2150: a show left while it is seen through her own eyes: a cut, not a way out through her head', (t) => {
  const V = (...a) => new THREE.Vector3(...a), view = { pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }, seen = glideFrom(t, { pos: V(0, 1.6, .1), target: V(0, 1.4, -5), fov: 60, eyes: true }, view);
  assert.ok(seen.every(p => Math.abs(p.z - 11) < 1e-6));
});
test('issue 2150: with 自動取景 off the glide leads to the lesson\'s own view as laid there (a wider lens before a wall), not to the framed one', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), ahead = app.slice(app.indexOf('lessonAhead=()=>{'), app.indexOf('drawn.look(scene,{all:true})'));
  assert.match(ahead, /if\(!\$\('auto-frame'\)\?\.checked\)\{stage\.shift\(\);unframed\.step\(\);\}else\{framing\.reset\(\)/); assert.doesNotMatch(ahead, /checked\)return null/);
});
test('issue 2150: a wall far behind where the lesson stands is no reason for another spot: 運動場 on an upright phone ended with a cut', () => {
  const V = (...a) => new THREE.Vector3(...a), after = far => {
    const scene = new THREE.Scene(), place = new THREE.Group(), wall = new THREE.Mesh(new THREE.BoxGeometry(4, 6, .3), new THREE.MeshStandardMaterial()); wall.position.set(-5, 3, far); place.add(wall); scene.add(place);
    const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera });
    const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => ({ pos: V(0, .9, 23.7), target: V(0, .9, 0), fov: 12 }), onRuntime() {}, changed() {}, sayInTurn() {} });
    player.settleAt({ end: { x: -5, z: 0, heading: 0 }, shot: { pos: V(0, 1.5, 4), target: V(0, 1, 0), fov: 40 } }); return Math.abs(place.position.x);
  };
  assert.equal(after(17), 5, 'she stays where the show left her'); assert.equal(after(5), 0, 'a wall right before her: the place\'s own spot');
});
test('issue 2197: a show\'s shot of two, she at its edge: on the way to the lesson she is in the picture from the first frame, and never leaves it', (t) => {
  const V = (...a) => new THREE.Vector3(...a), seen = glideFrom(t, { pos: V(1.6, 1.4, 3), target: V(1.6, 1.1, 0), fov: 35 }, { pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }); // half as wide as high: she stands left of it
  assert.ok(seen.every(p => Math.abs(p.x) < .98), seen.map(p => p.x.toFixed(2)).join(' ')); assert.ok(Math.abs(seen.at(-1).z - 11) < 1e-6, 'at the lesson\'s own place');
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i].x) <= Math.abs(seen[i - 1].x) + .02, 'only ever nearer the middle');
});
