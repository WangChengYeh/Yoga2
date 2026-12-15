// Luna in every lesson pose: a torn or folded surface shows as mesh edges
// drawn out. The person, 2026-12-12: 「腋下 破圖」 then 「Luna 要擺出各種瑜伽姿勢都要漂亮」.
// Before the armpit fix (PR 191) the top's side edge stood out like a fin in
// the star pose and its longest edge grew 7.6 cm; after it, 3.5 cm. Bending
// itself grows an edge 5.4 cm at most (side bend), so 6 cm is the limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { poseFrames } from './helpers/pose-frames.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';

const LIMIT = 0.06;

test('Luna: no mesh edge is drawn out more than 6 cm in any lesson pose', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  let mesh; model.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const index = mesh.geometry.index, count = mesh.geometry.attributes.position.count, pairs = new Set();
  for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) {
    const a = index.getX(t + k), b = index.getX(t + (k + 1) % 3); pairs.add(a < b ? a * count + b : b * count + a);
  }
  const edges = Uint32Array.from([...pairs].flatMap((e) => [Math.floor(e / count), e % count]));
  const posed = () => {
    model.updateMatrixWorld(true); const out = new Float32Array(count * 3), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    return out;
  };
  const length = (p, a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  pose(0); const rest = posed(), worst = [];
  for (const { id, name, time } of poseFrames(ALL_LESSONS)) {
    pose(time, id); const p = posed(); let most = 0;
    for (let e = 0; e < edges.length; e += 2) most = Math.max(most, length(p, edges[e], edges[e + 1]) - length(rest, edges[e], edges[e + 1]));
    if (most > LIMIT) worst.push(`${name} (${id}) ${time}s: ${(most * 100).toFixed(1)} cm`);
  }
  assert.deepEqual(worst, [], 'mesh drawn out (torn) in these poses');
});
