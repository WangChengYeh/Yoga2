// Issue 918: the town seen from the tower is the town itself, under her; and it is back where it was when she leaves.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOverlook, under, AHEAD } from '../src/flow/overlook.js';
import { heightAt, doorAt, HIGH, LIFT, DOOR, TOWN_VIEW } from '../src/show-kit/tower-spots.js';
import { HILL_SPOT, HILL } from '../src/coach/roam/hill.js';
import { gateSpots, GATES_PER_MAP, TOWN, SHORE_Z } from '../src/coach/roam/level-layout.js';

const spot = { cx: 11.4, cz: -15.5, heading: 0 };
test('issue 918: the tower\'s lot is under her, the far corner of the town and the sea behind her, wherever the lot is', () => {
  for (const s of [spot, { cx: -5.2, cz: -3.7 }, { cx: 11.4, cz: -32.9 }]) {
    const world = new THREE.Group(), at = under(s, 13); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn; world.updateMatrixWorld(true);
    const lot = world.localToWorld(new THREE.Vector3(s.cx, 0, s.cz)), sea = world.localToWorld(new THREE.Vector3(AHEAD.x, 0, AHEAD.z));
    assert.ok(Math.hypot(lot.x, lot.y + 13, lot.z) < 1e-6, lot.toArray().join()); assert.ok(Math.abs(sea.x) < 1e-6 && sea.z < 0, sea.toArray().join());
  }
});
test('the tower stands on the hill: the town lies as much lower as the hill is high, before her, the sea to her right', () => {
  const at = under(HILL_SPOT, 26), world = new THREE.Group(); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn; world.updateMatrixWorld(true);
  assert.ok(Math.abs(at.y + 26 + HILL.top) < .1); for (const { cx: x, cz: z } of [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)]) { const p = world.localToWorld(new THREE.Vector3(x, 0, z)); assert.ok(p.z < 0, `${x},${z}: ${p.x.toFixed(0)},${p.z.toFixed(0)}`); } // issue 1285: the town round the mat
  assert.ok(world.localToWorld(new THREE.Vector3(0, 0, SHORE_Z - 4)).x > 0, 'the sea to her right');
});
test('issue 918: in the tower its own house is gone and the town goes on; left, all is as before', () => {
  const world = new THREE.Group(), houses = new THREE.Group(), own = new THREE.Group(), other = new THREE.Group(); own.name = 'Yoga2Gate-tower'; houses.add(other, own); world.add(houses); world.visible = false;
  let lived = 0; const o = createOverlook({ world, houses, alive: () => lived++ }), gate = { id: 'tower', spot };
  assert.equal(o.step({}, gate), false); assert.equal(world.visible, false, 'a place without a view');
  o.step({ overTown: 0 }, gate); assert.equal(world.position.y, -0); o.step({ overTown: 13 }, gate); assert.equal(world.position.y, -13); assert.ok(world.visible && !own.visible && other.visible); assert.equal(lived, 2);
  o.step({ overTown: 13 }, gate, { still: true }); assert.equal(lived, 2, '暫停: the town stands still too');
  o.leave(); assert.ok(own.visible && !world.visible && !o.on); assert.deepEqual([...world.position.toArray(), world.rotation.y], [0, 0, 0, 0]);
});
test('issue 918: the lift goes up once, with its doors shut; in the lesson she is at the top', () => {
  let was = -1; for (let t = 0; t <= 30; t += .1) { const h = heightAt(t); assert.ok(h >= was); if (h > 0 && h < HIGH) assert.equal(doorAt(t), 0, `${t.toFixed(1)} s`); was = h; }
  assert.equal(heightAt(LIFT.up), 0); assert.equal(heightAt(null), HIGH); assert.equal(doorAt(null), 1); assert.ok(DOOR.open[0] >= LIFT.top);
});
// The person (issue 1232): 「要用第一人視角看整個city, 停個5秒」.
test('issue 2055: 「整個城市都在眼底」: from her own eyes every house of the town is on the picture, a phone held upright too, and the sea; nothing of the deck stands before her eyes', async () => {
  const tower = (await import('../src/shows/tower.js')).default, at = under(HILL_SPOT, HIGH), world = new THREE.Group(); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn; world.updateMatrixWorld(true);
  assert.ok(TOWN_VIEW.to - TOWN_VIEW.from >= 5); assert.ok(tower);
  for (const [eyes, name] of [[[.6, 1.5, -1.4], 'at the telescope'], [[.3, 1.5, -1.2], 'pointing']]) for (const [aspect, fov] of [[390 / 844, 62], [430 / 932, 62], [844 / 390, 52]]) {
    const cam = new THREE.PerspectiveCamera(fov, aspect, .05, 300); cam.position.set(...eyes); cam.lookAt(...TOWN_VIEW.look); cam.updateMatrixWorld(true); const on = (x, y, z) => { const q = world.localToWorld(new THREE.Vector3(x, y, z)).project(cam); return Math.abs(q.x) < 1 && q.y < .95 && q.y > -.72 && q.z < 1; };
    const off = [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)].filter(({ cx, cz }) => !on(cx, 1.5, cz)); // of both blocks' 32 lots at most the nearest one at the corner
    assert.ok(off.length <= 1, `${name}, ${aspect.toFixed(2)}: ${off.map(o => `${o.cx}, ${o.cz}`).join(' | ')}`);
  }
});

test('issue 2070: from her own eyes no rail, post or telescope of the deck lies across the town; before and after them the railing stands', async () => {
  const brush = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: [] })), set: (o, k, v) => { o[k] = v; return true; } }), was = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }) };
  try {
    const venue = await (await import('../src/venues/tower.js')).default.build({ THREE, quality: 'high' }), ray = new THREE.Raycaster(), eyes = new THREE.Vector3(.6, 1.5, -1.4);
    const cam = new THREE.PerspectiveCamera(62, 390 / 844, .05, 300); cam.position.copy(eyes); cam.lookAt(...TOWN_VIEW.look); cam.updateMatrixWorld(true);
    const solid = second => { venue.update({ t: second }); venue.group.updateMatrixWorld(true); const seen = []; venue.group.traverseVisible(o => { if (o.isMesh && !o.material.transparent) seen.push(o); }); let hits = 0;
      for (let y = -.7; y <= .95; y += .015) for (let x = -.9; x <= .9; x += .3) { ray.setFromCamera(new THREE.Vector2(x, y), cam); ray.far = 6; if (ray.intersectObjects(seen, false).length) hits++; } return hits; };
    assert.equal(solid(TOWN_VIEW.from + 1), 0); assert.ok(solid(TOWN_VIEW.to + 1) > 0, 'the railing is there again');
  } finally { globalThis.document = was; }
});
test('issue 2150: nothing of the lift throws a shadow on the town under her: a black block slid over road, trees and beach on the way up', async () => {
  const { default: venue } = await import('../src/venues/tower.js'), v = await venue.build({ THREE, quality: 'normal' }), high = []; v.update({ t: 11 });
  v.group.traverse(o => { if (o.isMesh && o.castShadow && o.parent.name !== 'Yoga2Telescope') { const b = new THREE.Box3().setFromObject(o); high.push([o.name, o.geometry.type, ...b.min.toArray().concat(b.max.toArray()).map(n => +n.toFixed(1))].join(' ')); } });
  assert.deepEqual(high, []); v.dispose();
});
