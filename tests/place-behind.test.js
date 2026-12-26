import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createPlaceBehind, onMat } from '../src/flow/place-behind.js';
import { createStageCamera, REACH, roundEyes } from '../src/devices/stage-camera/index.js';
import { createBars } from '../src/devices/bars/index.js';
import { ORBIT } from '../src/devices/display/scene.js';

const setUp = () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera });
  return { scene, camera, behind: createPlaceBehind({ scene, stageCamera, practiceView: () => ({ pos: new THREE.Vector3(0, 1, 10), target: new THREE.Vector3(0, 1, 0) }) }) }; };

test('behind her in a level: the lesson sees as far as the venue\'s sky, and its fog begins behind her, not before', () => {
  const { scene, camera, behind } = setUp(), was = scene.fog; behind.enter({ sky: 0x0c1226, fog: new THREE.Fog(0x0c1226, 4.2, 15) });
  assert.equal(scene.fog.near, 4.2); assert.ok(camera.far >= 300, 'the beach\'s sky is 300 m away');
  behind.show({ lesson: true }); assert.ok(scene.fog.near >= 10 && scene.fog.far >= 20, `${scene.fog.near} ${scene.fog.far}`);
  behind.show(); assert.equal(scene.fog.near, 4.2, 'the next show has its own fog again');
  behind.leave(); assert.equal(scene.fog, was); behind.show({ lesson: true }); assert.equal(scene.fog, was);
  assert.equal(ORBIT.far, REACH.room);
});

test('a bar over the picture: the whole shot is above it, and without it the camera is as before', () => {
  const camera = new THREE.PerspectiveCamera(40, 2, .1, 100), stage = createStageCamera({ camera }), size = { width: 800, height: 400 };
  camera.position.set(0, 0, 5); camera.updateMatrixWorld(); const low = () => new THREE.Vector3(0, -5 * Math.tan(20 * Math.PI / 180), 0).project(camera).y;
  assert.ok(Math.abs(low() + 1) < 1e-6); stage.underBar(80, size); assert.ok(Math.abs(low() + .6) < 1e-6, 'the shot\'s lowest edge is the bar\'s top'); assert.equal(camera.aspect, 2.5);
  // The page was measured again (省電模式, 重設視角, the 3D given back, the browser's bars): the whole canvas's shape was put in; the next frame has the bar's again.
  const above = camera.aspect; stage.aspect = 2; stage.underBar(80, size); assert.equal(camera.aspect, above, 'she is not stretched');
  stage.underBar(0, size); assert.ok(Math.abs(low() + 1) < 1e-6); assert.equal(camera.aspect, 2); assert.equal(camera.view.enabled, false);
  const box = top => ({ getBoundingClientRect: () => ({ top, bottom: top + 60, height: 60 }) }), picture = { getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }) };
  for (const [top, covers] of [[324, 76], [420, 0], [10, 0]]) assert.equal(createBars({ getElementById: id => (id === 'level-panel' ? box(top) : null) }).covers(picture), covers);
});

test('coming near in a show goes to her, also when the shot looks past her (a serve)', () => {
  const eyes = [-4, 1.6, 0], shot = roundEyes({ pos: [-8, 2, 2], target: [0, 1.7, 0] }, eyes, { zoom: .3 }); shot.target.forEach((v, i) => assert.ok(Math.abs(v - eyes[i]) < 1e-6));
});

test('回地圖 said in the yoga hall is the button\'s way out: out of its door, with the view over the town', () => {
  const flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), at = flow.slice(flow.indexOf("case 'back_to_map':"), flow.indexOf("case 'again_level':"));
  assert.match(at, /playMode\.setMode\(true\)/); assert.doesNotMatch(at, /[^.]mode\(true\)/);
});
test('a lesson made smaller: no farther than the venue\'s wall, as everywhere (stageCamera.walls); in the open the fog stays behind her; leaving gives the town\'s back', () => {
  const scene = new THREE.Scene(), stageCamera = createStageCamera({ camera: new THREE.PerspectiveCamera(12, .5, .1, 40) }), town = () => Infinity; stageCamera.walls = town;
  const behind = createPlaceBehind({ scene, stageCamera, practiceView: () => ({ pos: new THREE.Vector3(0, 1, 10), target: new THREE.Vector3(0, 1, 0) }) });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 8, .2), new THREE.MeshBasicMaterial()); wall.position.z = 14; const group = new THREE.Group(); group.add(wall);
  behind.enter({ group, sky: 0, fog: new THREE.Fog(0, 4, 15) }); behind.show({ lesson: true }); assert.notEqual(stageCamera.walls, town, 'the venue\'s walls while she is in it');
  const way = stageCamera.walls([0, 1, 0], [0, 1, 1], { most: 25 }); assert.ok(way > 13 && way < 14, `${way}`);
  assert.ok(stageCamera.walls([0, 1, 0], [0, 1, -1], { most: 25 }) >= 25 && scene.fog.near >= 25);
  behind.leave(); assert.equal(stageCamera.walls, town, 'the town\'s again');
});

// The mat is hers: what of a venue stands on it is put away for the lesson, and back after it (IC設計龍頭's train).
const box = (w, h, d, at) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.position.set(...at); return m; };
function place() {
  const group = new THREE.Group(), train = new THREE.Group(), hall = new THREE.Group();
  train.add(box(1.7, .95, 2.6, [0, .78, -1.7]), box(2.1, .55, 2.4, [0, .62, .85])); train.position.set(0, 0, 2.2); // IC設計龍頭's: its engine round her
  hall.add(box(30, .2, 30, [0, -.1, 0]), box(.4, 3, .4, [0, 1.5, .4]), box(1, 2, 1, [6, 1, -6]), box(.3, .3, .3, [.4, .15, -.3])); // a floor, a post on the mat before her, a thing aside, a kitten by her feet
  group.add(train, hall, box(1, 1, 1, [3, .5, 0]));
  return { group, train, hall };
}

test('what stands on her mat and hides her: a small thing whole, a big one looked into; the floor, what is aside and the kitten by her stay', () => {
  const { group, train, hall } = place(), found = onMat(group);
  assert.deepEqual(found, [train, hall.children[1]]);
});

test('put away for the lesson, back for the show and when she leaves', () => {
  const { group, train } = place(), scene = new THREE.Scene(), camera = { far: 0, project() {} };
  const behind = createPlaceBehind({ scene, stageCamera: camera });
  behind.enter({ group }); assert.equal(train.visible, true, 'the show has its train');
  behind.show({ lesson: true }); assert.equal(train.visible, false, 'the lesson does not');
  behind.show(); assert.equal(train.visible, true);
  behind.show({ lesson: true }); behind.leave(); assert.equal(train.visible, true, 'the venue is left as it was');
});

test('issue 1299 (鐵塔上「這裡的縮小倍率很低」): a venue lets the camera out as far as it is drawn: 40 m round its mat; the tower, with the whole town under her, as far as the town; back on the map, the venue\'s again', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, .5, .1, 520), stageCamera = createStageCamera({ camera, controls: { target: new THREE.Vector3(), update() {} } });
  const behind = createPlaceBehind({ scene, stageCamera }), eyes = [0, 1.5, 0], shot = { pos: [0, 1.2, 9], target: [0, 1, 0] };
  const farthest = () => { stageCamera.person.set({ zoom: 1e4 }); const out = stageCamera.laid(shot, eyes, { setting: 1 }); return Math.hypot(...out.pos.map((v, i) => v - eyes[i])); };
  behind.enter({ sky: 0xbfe0f2 }); assert.equal(stageCamera.reach, REACH.venue); assert.ok(Math.abs(farthest() - REACH.venue) < .5, 'a venue: 40 m');
  behind.leave(); behind.enter({ sky: 0xbfe0f2, get overTown() { return 30; } }); assert.equal(stageCamera.reach, REACH.town); assert.ok(farthest() > 300, `the tower: ${farthest().toFixed(1)} m`);
  behind.leave(); assert.equal(stageCamera.reach, REACH.venue);
});
test('issue 2055: what moves in a venue is where it belongs before her front is looked at: not all of it at the middle, as it is built', () => {
  const group = new THREE.Group(), fish = new THREE.Mesh(new THREE.BoxGeometry(2, 3, .4), new THREE.MeshBasicMaterial()); fish.position.set(0, 1, 1); group.add(fish);
  const { behind } = setUp(); let asked = null; behind.enter({ group, update(t) { asked = t; fish.position.set(0, 1, -6); } });
  assert.deepEqual(asked, { idle: 0 }); assert.equal(behind.clear(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.3, 3.7)), true); behind.leave();
});

test('issue 584: no rail right before the lesson\'s lens; the show keeps its maker\'s shot', () => {
  const scene = new THREE.Scene(), stageCamera = createStageCamera({ camera: new THREE.PerspectiveCamera(12, 2, .1, 40) });
  const behind = createPlaceBehind({ scene, stageCamera, practiceView: () => ({ pos: new THREE.Vector3(0, 1, 14.2), target: new THREE.Vector3(0, 1, 0) }) }), group = new THREE.Group(); group.add(box(30, .06, .06, [0, 1, 13.9]));
  behind.enter({ group }); assert.equal(stageCamera.walls([0, 1, 0], [0, 1, 1], { most: 14.2 }), 14.2);
  behind.show({ lesson: true }); let way; for (let i = 0; i < 40; i++) way = stageCamera.walls([0, 1, 0], [0, 1, 1], { most: 14.2 }); /* it glides there */ assert.ok(way < 13.7, `${way}`); behind.leave();
});
test('issue 2150: 擂台, the picture made smaller: the corner the camera stands behind is not drawn and is no wall: it was a third of the picture, and the camera jumped 1.3 m nearer for a moment', async () => {
  const any = new Proxy(() => any, { get: () => any, set: () => true }), had = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => any }) }; // a canvas that only takes what is drawn on it
  const { default: venue } = await import('../src/venues/ring.js'), { createWayBack } = await import('../src/coach/show/way-back.js'), v = await venue.build({ THREE, quality: 'normal' }), corners = v.seeThrough; if (had) globalThis.document = had; else delete globalThis.document; assert.equal(corners.length, 4);
  const seen = cam => { v.update({ t: 3, cam }); return corners.map(c => c.visible); };
  assert.ok(seen([0, 1.5, 4]).every(Boolean), 'from the front all four'); assert.deepEqual(seen([1.6, 1.5, 1.8]), [false, true, true, true], 'the shot itself is inside the ring: the person may make it smaller'); assert.deepEqual(corners.filter(c => { seen([4, 1.6, 4]); return !c.visible; }).map(c => c.userData.at), [[1, 1]]);
  v.group.updateMatrixWorld(true); const at = new THREE.Vector3(0, 1.1, 0), to = new THREE.Vector3(5, 1.6, 5), way = createWayBack(v.group, { skip: v.seeThrough })(at, to, { most: 6 }); assert.equal(way, 6); v.dispose();
});
