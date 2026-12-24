// What a coach other than Luna shows with his arms (issue 2099): 阿橘's go round his big head. And no arm or head goes where it should not.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { createAvatarCameraPointSource } from '../src/coach/watch/skeleton.js';
import { createPoseCompare, HOLD_AT } from '../src/coach/watch/pose-compare.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const ORANGE = 'public/coaches/orange.glb', ASPECT = .4 / .35;
async function coach(path) { const model = await loadCharacter(path), stage = new THREE.Group(); stage.add(model); const pose = prepareStandingCoach(model), source = createAvatarCameraPointSource(model, stage);
  return { model, at(id, t, change = (m) => m) { pose(t, id, change(structuredClone(coachMotionAt(id, t)))); stage.updateMatrixWorld(true); return source().points.map((p) => p && [...p]); } }; }
const seen = (points) => Array.from({ length: 33 }, (_, i) => { const p = points[i] || points[0]; return { x: .5 + p[0] * .35, y: .95 - p[1] * .4, z: 0, visibility: .99 }; });

test('issue 2099: with 阿橘 as the coach, arms like his are right, and arms like Luna\'s, and between; arms that hang are not', async () => {
  const luna = await coach(), orange = await coach(ORANGE);
  const score = (id, person) => { let now = 0; const c = createPoseCompare({ now: () => now }), hers = luna.at(id, 9), his = orange.at(id, 9), like = hers.map((p) => p && [...p]); hers.shown = his; const hanging = hers.map((p) => p && [...p]); for (const [a, ...rest] of [[11, 13, 15], [12, 14, 16]]) rest.forEach((i, n) => { hanging[i] = [hers[a][0] * 1.1, hers[a][1] - .28 * (n + 1), hers[a][2]]; });
    for (const [a, b] of [[11, 13], [13, 15], [12, 14], [14, 16]]) { const way = his[b].map((x, k) => x - his[a][k]), long = Math.hypot(...hers[b].map((x, k) => x - hers[a][k])) / Math.hypot(...way); like[b] = like[a].map((x, k) => x + way[k] * long); } // a person of Luna's build, the arms as his
    for (let i = 0; i < 12; i++) { c.update(seen(person === 'his' ? like : person === 'hers' ? hers : hanging), hers, id, now, ASPECT, now); now += 300; } return c.latest.score; };
  for (const id of ['reach', 'y1-morning-sun']) { assert.ok(score(id, 'his') >= HOLD_AT, `${id}, like 阿橘: ${score(id, 'his').toFixed(0)}`); assert.ok(score(id, 'hers') >= HOLD_AT, `${id}, like Luna`); assert.ok(score(id, 'down') < HOLD_AT - 15, `${id}, arms down: ${score(id, 'down').toFixed(0)}`); }
  assert.match(readFileSync('src/app.js', 'utf8'), /l\.points\.shown=coachSkeletonSource\(\)\.points/);
});
test('issue 2099: into 三角式 her arms go down without a jump: no wrist moves 4 cm in a sixtieth of a second', async () => {
  for (const path of [undefined, 'public/coaches/man.glb']) { const c = await coach(path); let was = null;
    for (const from of [2.8, 35.2]) { was = null; for (let t = from; t < from + .6; t += 1 / 60) { const p = c.at('y1-triangle', t); if (was) for (const i of [15, 16]) { const d = Math.hypot(...p[i].map((x, k) => x - was[i][k])); assert.ok(d < .04, `${path || 'Luna'} ${t.toFixed(2)} s: ${(d * 100).toFixed(1)} cm`); } was = p; } } }
});
test('issue 2099: in 下犬式 every coach\'s head hangs off the mat', async () => {
  for (const path of [undefined, 'public/coaches/man.glb', ORANGE]) { const c = await coach(path); c.at('y1-down-dog', 12); const v = new THREE.Vector3(); let head = Infinity, low = Infinity;
    c.model.traverse((s) => { if (!s.isSkinnedMesh) return; const at = s.skeleton.bones.findIndex((b) => /Head$/.test(b.name)), { position, skinIndex, skinWeight } = s.geometry.attributes;
      for (let i = 0; i < position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === at) w += skinWeight.getComponent(i, k); s.getVertexPosition(i, v).applyMatrix4(s.matrixWorld); low = Math.min(low, v.y); if (w > .8) head = Math.min(head, v.y); } });
    assert.ok(head - low > .025, `${path || 'Luna'}: ${((head - low) * 100).toFixed(1)} cm`); }
});
