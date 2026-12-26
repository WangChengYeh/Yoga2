// Issues 780 and 782 (「貓咪要可以點擊、會近距離看貓」).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { crouched } from '../src/coach/roam/play-motion.js';
import { createKittenLook } from '../src/coach/roam/kitten-look.js';
import { kittens } from '../src/show-kit/kitten.js';
import { besideKitten, NEAR, TOWN_KITTENS } from '../src/coach/roam/play-kittens.js';
import { chapterMap, TOWN } from '../src/coach/roam/level-layout.js';
import { LEVELS } from '../src/levels/index.js';

function town({ blockers = [], eyes = { x: .5, y: 1.5, z: -3 } } = {}) {
  const camera = new THREE.PerspectiveCamera(45, 412 / 880, .1, 400), controls = { target: new THREE.Vector3(0, 0, -6), update() {}, minDistance: 2, maxDistance: 40, minPolarAngle: 0, maxPolarAngle: 1.4, minAzimuthAngle: -1, maxAzimuthAngle: 1 };
  camera.position.set(0, 9, 6); camera.lookAt(controls.target); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  const cats = kittens([{ look: 'orange', doing: 'sit', at: [-1, 0, -6], size: 2 }, { look: 'grey', size: 2, path: [[1, -7], [3, -7]] }, { look: 'cream', doing: 'sleep', at: [0, 0, -4], size: 2, turn: 20 }]); cats.update(0);
  const t = { camera, controls, cats, places: [{ key: 'town', cats, blockers, eyes }], walls: blockers }, stage = createStageCamera({ camera, controls });
  t.look = createKittenLook({ camera, controls, stageCamera: stage, height: () => 880, places: () => t.places }); stage.follow(() => (t.look.on ? 'kitten' : 'map')); t.stage = stage;
  t.where = i => { const s = cats.spots()[i], p = new THREE.Vector3(s.x, s.y + .4, s.z).project(camera); return [p.x, p.y]; };
  t.run = (from, seconds) => { for (let s = from; s <= from + seconds; s += 1 / 30) { cats.update(s); t.look.update(s); camera.updateMatrixWorld(true); } };
  return t;
}
for (const [i, name] of [[0, 'sitting'], [1, 'walking'], [2, 'sleeping']]) test(`a tap on the ${name} kitten: close to it, face to face; a tap again: back as it was`, () => {
  const t = town(), home = t.camera.position.clone(), aim = t.controls.target.clone();
  assert.equal(t.look.tap(...t.where(i), 0), true); t.stage.as('map').setPosition(9, 9, 9); t.run(0, 2);
  const s = t.cats.spots()[i]; assert.ok(t.camera.position.distanceTo(new THREE.Vector3(.5, 1.5, -3)) < .2, 'at her eyes'); assert.notEqual(t.camera.zoom, 1, 'the lens frames it');
  const head = t.cats.group.children[i].getObjectByName('head'), to = t.camera.position.clone().sub(new THREE.Vector3(...s.head)).normalize(), face = head.getWorldDirection(new THREE.Vector3()); assert.ok(face.angleTo(to) < .6, `its face is to her: ${face.angleTo(to)}`);
  if (i === 1) { const before = t.cats.spots()[1]; t.run(2, 1); const after = t.cats.spots()[1]; assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < .01, 'it waits'); }
  assert.equal(t.look.tap(.9, .9, 3), true); t.run(3, 1); assert.equal(t.look.on, false); assert.ok(t.camera.position.distanceTo(home) < 1e-6); assert.ok(t.controls.target.distanceTo(aim) < 1e-6);
  assert.equal(t.controls.maxDistance, 40); assert.equal(t.controls.minDistance, 2); assert.equal(t.camera.zoom, 1);
});
test('it is seen from the coach\'s eyes, a far one as large as a near one', () => {
  const high = eyes => { const t = town({ eyes }); t.look.tap(...t.where(0), 0); t.run(0, 2); t.camera.updateProjectionMatrix(); const s = t.cats.spots()[0]; assert.ok(t.camera.position.distanceTo(new THREE.Vector3(eyes.x, eyes.y, eyes.z)) < .2);
    return new THREE.Vector3(s.x, s.y + .8, s.z).project(t.camera).y - new THREE.Vector3(s.x, s.y, s.z).project(t.camera).y; };
  const near = high({ x: -.5, y: 1.5, z: -5 }), far = high({ x: 2, y: 1.5, z: 6 }); assert.ok(near > .4 && far > .4 && far < 1.6, `${near} ${far}`);
});
test('a tap elsewhere is not the kittens\'; nor one on a kitten behind a house; going into a level ends the look', () => {
  const t = town(); assert.equal(t.look.tap(.9, .9, 0), false); assert.equal(t.look.on, false);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 8, .2), new THREE.MeshBasicMaterial()); wall.position.set(-1, 2, -5); wall.updateMatrixWorld(true);
  const behind = town({ blockers: [wall] }); assert.equal(behind.look.tap(...behind.where(0), 0), false);
  t.look.tap(...t.where(0), 0); t.run(0, 1); t.places = []; t.look.update(1.1); assert.equal(t.look.on, false);
  const b = town(); b.look.tap(...b.where(0), 0); b.run(0, 1); b.places[0].busy = true; assert.equal(b.look.on, false, 'a lesson begins'); b.look.update(1.1); assert.deepEqual(b.camera.position.toArray(), [0, 9, 6]); assert.equal(b.look.tap(...b.where(0), 2), false); assert.equal(t.controls.maxDistance, 40);
});

test('a far one in the town: she walks up to it first, it waits for her, and then the look begins (issue 789)', () => {
  const t = town(), place = t.places[0], her = { x: 6, z: -7, busy: false }; let sent = null, faced = 0;
  Object.assign(place, { far: s => Math.hypot(s.x - her.x, s.z - her.z), walk: s => { sent = besideKitten(s, her); her.busy = true; place.still = false; return true; }, face: () => { faced++; }, still: true });
  assert.equal(t.look.tap(...t.where(1), 0), true); assert.equal(t.look.on, false, 'the map keeps the camera'); t.run(0, 2); assert.equal(t.look.on, false);
  const s = t.cats.spots()[1]; t.run(2, 1); assert.ok(Math.hypot(t.cats.spots()[1].x - s.x, t.cats.spots()[1].z - s.z) < .01, 'it waits');
  Object.assign(her, { x: sent.x, z: sent.z }); assert.ok(place.far(s) <= NEAR, `${place.far(s)}`); place.still = true; t.run(3, 1); assert.equal(t.look.on, true); assert.equal(faced, 1);
  // Sent elsewhere on the way: no look.
  const u = town(), q = u.places[0]; Object.assign(q, { far: () => 5, walk: () => { q.still = false; return true; }, still: true }); u.look.tap(...u.where(0), 0); u.run(0, .5); q.still = true; u.run(.5, 1); assert.equal(u.look.on, false);
});
test('beside every kitten of the town she stands within a metre, and at no building\'s door', () => {
  const doors = chapterMap(LEVELS, 1, {}, { all: true }).gates.map(g => g.spot);
  for (const k of TOWN_KITTENS) for (const [x, z] of k.at ? [[k.at[0], k.at[2]]] : k.path) for (const from of [{ x: 0, z: 0 }, { x: 9, z: -7 }, { x: -9, z: -20 }]) {
    const b = besideKitten({ x, z }, from); const d = Math.hypot(b.x - x, b.z - z); assert.ok(d <= NEAR && d > 1.6, `${d}`);  for (const d of doors) assert.ok(Math.hypot(b.x - d.x, b.z - d.z) > TOWN.reach, `${x},${z}`);
  }
});
test('all of it is in the picture, ears to tail, on a phone held upright or a wide screen (issue 802)', () => {
  for (const aspect of [390 / 844, 1.6]) for (const i of [0, 1, 2]) for (const side of [-1, 1]) {
    const spot = town().cats.spots()[i], eyes = { x: spot.x + side * 1.3, y: .75, z: spot.z + 1.3 }, t = town({ eyes }); t.camera.aspect = aspect; t.camera.updateProjectionMatrix(); if (!t.look.tap(...t.where(i), 0)) assert.fail('no tap'); t.run(0, 3); t.camera.updateProjectionMatrix(); t.camera.updateMatrixWorld(true);
    let far = 0; const p = new THREE.Vector3(); t.cats.group.children[i].traverse(o => { const a = o.geometry?.attributes.position; if (!a) return; for (let k = 0; k < a.count; k++) { p.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld).project(t.camera); far = Math.max(far, Math.abs(p.x), Math.abs(p.y)); } });
    assert.ok(far < .95 && far > .4, `${aspect} ${i} ${side}: ${far}`);
  }
});
test('all of it is in the picture also when a wall is near: its own spot is not cut, and where a turn is cut the lens is as much wider (random walk 919918, v0.18.127)', () => {
  for (const aspect of [390 / 844, 1.6]) for (const i of [0, 1, 2]) for (const side of [-1, 1]) {
    const spot = town().cats.spots()[i], eyes = { x: spot.x + side * 1.3, y: .75, z: spot.z + 1.3 }, t = town({ eyes }); t.stage.walls = (from, to, { most }) => most * .5; /* a house half way */ t.camera.aspect = aspect; t.camera.updateProjectionMatrix(); if (!t.look.tap(...t.where(i), 0)) assert.fail('no tap'); t.run(0, 3); t.camera.updateProjectionMatrix(); t.camera.updateMatrixWorld(true);
    let far = 0; const p = new THREE.Vector3(); t.cats.group.children[i].traverse(o => { const a = o.geometry?.attributes.position; if (!a) return; for (let k = 0; k < a.count; k++) { p.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld).project(t.camera); far = Math.max(far, Math.abs(p.x), Math.abs(p.y)); } });
    assert.ok(far < .95 && far > .4, `${aspect} ${i} ${side}: ${far}`);
  }
});
test('she crouches before it, the camera comes down with her eyes, and she stands up again after (issue 795)', () => {
  const t = town(), eyes = t.places[0].eyes; assert.equal(t.look.crouch, 0); t.look.tap(...t.where(0), 0);
  for (let s = 0; s <= 2; s += 1 / 30) { eyes.y = 1.5 - .7 * t.look.crouch; t.cats.update(s); t.look.update(s); }
  assert.equal(t.look.crouch, 1); assert.ok(t.look.at); assert.ok(Math.abs(t.camera.position.y - .8) < .1, `${t.camera.position.y}`);
  t.look.tap(.9, .9, 2.1); t.run(2.1, 1); assert.equal(t.look.crouch, 0); assert.equal(t.look.on, false);
});
test('crouched: the knees bend, and standing up she is as before', () => {
  const still = { armAngle: .12, lean: 0, depth: 0 }; assert.equal(crouched(still, 0), still); const down = crouched(still, 1); assert.ok(down.knee > 1.4); assert.ok(crouched(still, .5).knee < down.knee); assert.equal(down.armAngle, .12);
});

// Found by the random walk, 2026-12-17: 「回地圖」 during a look, and the town took the kitten's close view for its own.
test('a place that is left takes the camera back first: it stands where it stood before the look, lens and all', () => {
  const t = town(), before = t.camera.position.clone(), aim = t.controls.target.clone(); assert.equal(t.look.tap(...t.where(0), 0), true); t.run(0, 2);
  assert.equal(t.look.on, true); assert.ok(t.camera.position.distanceTo(before) > 1);
  t.stage.takeBack(); assert.equal(t.look.on, false); assert.ok(t.camera.position.distanceTo(before) < 1e-6); assert.ok(t.controls.target.distanceTo(aim) < 1e-6); assert.equal(t.camera.zoom, 1);
  t.camera.position.set(1, 2, 3); t.stage.takeBack(); assert.deepEqual(t.camera.position.toArray(), [1, 2, 3], 'given back once');
});
test('in the yoga hall her own mat is not in the picture of the kitten, and the camera sees near things again after it', () => {
  const t = town(); t.places[0].bare = true; t.look.tap(...t.where(0), 0); t.run(0, 2);
  const box = t.cats.box(0), cam = t.camera, depth = p => -p.clone().applyMatrix4(cam.matrixWorldInverse).z; cam.updateMatrixWorld(true);
  assert.ok(cam.near > .5 * cam.position.distanceTo(t.controls.target), `${cam.near}`);
  for (let i = 0; i < 8; i++) assert.ok(depth(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)) > cam.near, 'all of the kitten is there');
  t.look.tap(.9, .9, 3); t.run(3, 1); assert.equal(cam.near, .1);
  const out = town(); out.look.tap(...out.where(0), 0); out.run(0, 2); assert.equal(out.camera.near, .1, 'in the town the street goes on to her feet');
});

test('at the kitten the camera is in the coach\'s head: she is not drawn (issue 930); before and after it she is', () => {
  const t = town(); assert.equal(t.look.inside, false); t.look.tap(...t.where(0), 0); t.look.update(.05); assert.equal(t.look.inside, false, 'still on its way');
  t.run(.1, 2); assert.equal(t.look.inside, true); t.look.tap(0, 0, 3); t.look.update(3); assert.equal(t.look.inside, false, 'back again'); t.run(3, 2); assert.equal(t.look.inside, false);
});

test('the program glides to the kitten; there the person turns her look and zooms the lens, from her eyes all the time; their own setting from before comes back after (issue 1226: 「第一人視角看貓咪」)', () => {
  const t = town(); t.stage.person.set({ turnDeg: 30, zoom: 1.4 }); const before = t.stage.person.value;
  t.look.tap(...t.where(0), 0); assert.equal(t.look.gliding, true, 'on the way it is the program\'s'); t.run(0, .3); assert.equal(t.look.gliding, true);
  t.run(.3, 1); assert.equal(t.look.gliding, false, 'there it is the person\'s'); assert.deepEqual(t.stage.person.value, { turnDeg: 0, upDeg: 0, zoom: 1 });
  const eyes = t.camera.position.clone(), lens = t.camera.zoom, way = t.controls.target.clone().sub(eyes).normalize();
  t.stage.person.add({ turnDeg: 60, upDeg: -10 }); t.run(1.4, .1);
  assert.ok(t.camera.position.distanceTo(eyes) < .01, `the camera stays at her eyes: ${t.camera.position.distanceTo(eyes)}`); assert.ok(t.look.inside, 'she is not drawn');
  const now = t.controls.target.clone().sub(eyes).normalize(); assert.ok(Math.abs(now.angleTo(way) - Math.PI / 3) < .25, `her look turned: ${now.angleTo(way)}`);
  t.stage.person.add({ zoom: 2 }); t.run(1.6, .1); assert.ok(t.camera.position.distanceTo(eyes) < .01, 'zoomed out: still at her eyes, never over her head');
  assert.ok(t.camera.zoom < lens * .6, `a wider lens: ${t.camera.zoom} < ${lens}`);
  t.stage.person.add({ zoom: .2 }); t.run(1.8, .1); assert.ok(t.camera.zoom > lens, 'zoomed in: nearer by the lens');
  t.look.tap(.9, .9, 2); assert.equal(t.look.gliding, true, 'back is the program\'s'); t.run(2, 1); assert.equal(t.look.on, false);
  assert.deepEqual(t.stage.person.value, before, 'theirs again');
});

test('she turns squarely to the kitten, as soon as she may turn (issue 1226)', () => {
  const t = town(); let busy = 3; const faced = []; t.places[0].face = s => (busy-- > 0 ? false : (faced.push(s), true));
  t.look.tap(...t.where(0), 0); t.run(0, .5); assert.equal(faced.length, 1, 'once, after she was busy'); assert.equal(faced[0], t.look.at);
});

test('a tap on a kitten in a lesson: the lesson stands still while she looks, and goes on after (issue 1233 「點貓咪沒效」)', () => {
  const t = town(), calls = []; let playing = true;
  t.places = [{ ...t.places[0], get busy() { return playing; }, hold: () => { calls.push('hold'); playing = false; }, letGo: () => { calls.push('go on'); playing = true; } }];
  assert.equal(t.look.tap(...t.where(0), 0), true, 'the tap is the kitten\'s'); t.run(0, 2);
  assert.equal(t.look.on, true, 'looking at it'); assert.deepEqual(calls, ['hold']);
  t.look.tap(.9, .9, 3); t.run(3, 1); assert.equal(t.look.on, false); assert.deepEqual(calls, ['hold', 'go on']);
  const busy = town(); busy.places = [{ ...busy.places[0], busy: true }]; assert.equal(busy.look.tap(...busy.where(0), 0), false, 'a place that cannot hold: no look');
});

test('issue 1221: after a reload with the camera turned round (behind and above the kitten), it is still seen from her eyes, its face to her, not its back from above', () => {
  for (const turnDeg of [150, -170]) {
    const t = town(); t.stage.person.set({ turnDeg, upDeg: 30 }); t.camera.position.set(-1, 10, -16); t.camera.lookAt(t.controls.target); t.camera.updateMatrixWorld(true);
    assert.equal(t.look.tap(...t.where(0), 0), true); t.run(0, 2);
    const s = t.cats.spots()[0], eyes = new THREE.Vector3(.5, 1.5, -3); assert.ok(t.camera.position.distanceTo(eyes) < .2, `${turnDeg}: at her eyes, not over the kitten: ${t.camera.position.toArray().map(v => v.toFixed(2))}`);
    const head = t.cats.group.children[0].getObjectByName('head'), to = t.camera.position.clone().sub(new THREE.Vector3(...s.head)).normalize(), face = head.getWorldDirection(new THREE.Vector3());
    assert.ok(face.angleTo(to) < .6, `${turnDeg}: its face is to her, not its back: ${face.angleTo(to).toFixed(2)}`);
  }
});
test('issue 2529: a tap on her own pet looks at it, as at the town\'s cats: it stops and looks back, she is stopped if she walks, and after it follows her again', async () => {
  const { createPetFollow } = await import('../src/coach/roam/pet-follow.js');
  for (const walking of [false, true]) {
    const t = town(), pet = createPetFollow(); pet.set({ kind: 'cat', look: 'orange' }); const her = { x: -.5, z: -5, heading: 0 }; let held = 0, busy = walking;
    const step = (from, s) => { for (let k = from; k <= from + s; k += 1 / 30) { if (busy) her.x += .03; pet.update(k, her); t.places[0].eyes = { x: her.x, y: 1.5, z: her.z }; t.places[0].busy = busy; t.look.update(k); t.camera.updateMatrixWorld(true); } };
    t.places = [{ key: 'pet', cats: pet.cats, blockers: [], eyes: { x: her.x, y: 1.5, z: her.z }, busy, hold: () => { held++; busy = false; } }]; step(0, 1);
    const s = pet.cats.spots()[0], p = new THREE.Vector3(s.x, s.y + .4, s.z).project(t.camera); assert.equal(t.look.tap(p.x, p.y, 1), true, 'the pet has the tap'); assert.equal(held, walking ? 1 : 0); step(1, 2); assert.equal(t.look.on, true);
    const seen = pet.cats.spots()[0]; her.heading = 2.5; step(3, 1); const now = pet.cats.spots()[0]; assert.ok(Math.hypot(now.x - seen.x, now.z - seen.z) < .01, 'it stays, though she turns'); assert.ok(Math.abs(Math.atan2(Math.sin(now.turn - Math.atan2(her.x - now.x, her.z - now.z)), Math.cos(now.turn - Math.atan2(her.x - now.x, her.z - now.z)))) < .1, 'and looks back');
    assert.equal(t.look.tap(.9, .9, 4), true); step(4, 3); assert.equal(t.look.on, false); assert.ok(Math.hypot(pet.spot.x - now.x, pet.spot.z - now.z) > .3, 'with her again');
    pet.set(null); assert.deepEqual(pet.cats.spots(), []);
  }
});
test('issue 2150: her own dog is told as a dog that is hers, on the list and in the words of the picture; the town\'s are cats', async () => {
  const { createPetFollow } = await import('../src/coach/roam/pet-follow.js'); const t = town(), pet = createPetFollow(); pet.set({ kind: 'dog', look: 'brown' }); pet.update(0, { x: -.5, z: -5, heading: 0 });
  t.places.push({ key: 'pet', cats: pet.cats, blockers: [], eyes: t.places[0].eyes, busy: false });
  const { list, places } = t.look, dogs = list.filter(c => c.kind === 'dog'); assert.equal(dogs.length, 1); assert.equal(dogs[0].hers, true); assert.ok(list.length > 1 && list.every(c => c === dogs[0] || (c.kind === 'cat' && !c.hers)));
  assert.deepEqual(places.map(p => p.name).sort(), [...list.slice(1).map(() => '貓'), '狗'].sort());
});
