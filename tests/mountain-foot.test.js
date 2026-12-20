// Issue 1361 (「山壁一片白」): by the tower's hill the rock's foot was raised with the hill and hung in the air; a camera low by the road
// looked under it and saw the sky through the mountain. The foot stays on the ground all round the road, so the rock is a wall there.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMountains, FOOT } from '../src/coach/roam/mountains.js';
import { roadAt, roadLength } from '../src/coach/roam/road.js';

test('issue 1361: the rock\'s foot is on the ground all round the road, by the tower\'s hill too', () => {
  const group = createMountains({}); group.updateMatrixWorld(true);
  const rock = []; group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) rock.push(o); });
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), high = [];
  for (let d = 0; d < roadLength(); d += .5) {
    const p = roadAt(d), o = FOOT + .005, x = p.x - o * Math.cos(p.heading), z = p.z + o * Math.sin(p.heading);
    ray.set(new THREE.Vector3(x, 300, z), down); const hit = ray.intersectObjects(rock, false)[0];
    if (!hit || hit.point.y > 1) high.push([+x.toFixed(1), +z.toFixed(1), hit ? +hit.point.y.toFixed(2) : null]);
  }
  assert.deepEqual(high.slice(0, 5), [], 'the rock hangs in the air (or is missing) at its foot here');
});
