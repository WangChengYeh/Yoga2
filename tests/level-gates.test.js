import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildingFor } from '../src/flow/level-buildings.js';
import { signSpot } from '../src/flow/level-gates.js';

// Issue 208: the door sign stands over the lintel and in front of eaves and roofs at its height.
test('door signs stand over the door and in front of the house', () => {
  const paint = color => new THREE.MeshStandardMaterial({ color });
  for (const venue of ['hall', 'house', 'shore', 'arena', 'gym', 'street', 'ring']) {
    const look = buildingFor(venue, paint), at = signSpot(look), half = 1.2 * .7 / 2;
    assert.ok(at.y - half >= (look.doorH || 2.1) + .2, `${venue}: over the lintel`);
    const box = new THREE.Box3();
    look.group.traverse(o => {
      if (!o.isMesh) return; box.setFromObject(o);
      if (box.max.y > at.y - half && box.min.y < at.y + half && box.max.x > at.x - .84 && box.min.x < at.x + .84) assert.ok(at.z > box.max.z, `${venue}: in front of ${o.name || 'a part'}`);
    });
  }
});
