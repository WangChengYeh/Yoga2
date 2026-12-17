// Issue 918: the town seen from the tower is the town itself, under her; and it is back where it was when she leaves.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOverlook, under } from '../src/flow/overlook.js';
import { heightAt, doorAt, HIGH, LIFT, DOOR } from '../src/show-kit/tower-spots.js';
import { TOWN } from '../src/coach/roam/level-layout.js';

const spot = { cx: 11.4, cz: -15.5, heading: 0 };
test('issue 918: the tower\'s lot is under her, the street by the sea behind her, wherever the lot is', () => {
  for (const s of [spot, { cx: -5.2, cz: -3.7 }, { cx: 11.4, cz: -32.9 }]) {
    const world = new THREE.Group(), at = under(s, 13); world.position.set(at.x, at.y, at.z); world.rotation.y = at.turn; world.updateMatrixWorld(true);
    const lot = world.localToWorld(new THREE.Vector3(s.cx, 0, s.cz)), sea = world.localToWorld(new THREE.Vector3(0, 0, TOWN.streets.at(-1)));
    assert.ok(Math.hypot(lot.x, lot.y + 13, lot.z) < 1e-6, lot.toArray().join()); assert.ok(Math.abs(sea.x) < 1e-6 && sea.z < 0, sea.toArray().join());
  }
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
