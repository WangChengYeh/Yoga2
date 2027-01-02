// The coaches' skin over the mat in the lessons' holds, for the floor-contact tests (issue 1906; split for the 5 s limit per file).
import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { floorUnder } from './gravity.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../../src/courses/index.js';

const LIMBS = { foot: /(Foot)$/, ball: /(ToeBase)$/, hand: /Hand/, knee: /(Left|Right)Leg$/, head: /Head$/, thigh: /UpLeg$/, trunk: /(Hips|Spine\d?)$/ };
/** A coach in the lesson: { model, pose, floor, heights(id, t) → each part's lowest skin over the floor (cm): { 'left foot': … } }. */
export async function coach(path) {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), floor = floorUnder(model), points = []; // [mesh, vertex, part]
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map((b) => b.name.replace(/Slim$|Half$/, '')), { skinIndex, skinWeight, position: at } = mesh.geometry.attributes;
    for (let i = 0; i < at.count; i++) {
      const w = {}; for (let k = 0; k < 4; k++) { const n = names[skinIndex.getComponent(i, k)]; w[n] = (w[n] || 0) + skinWeight.getComponent(i, k); }
      const [name, held] = Object.entries(w).sort((a, b) => b[1] - a[1])[0], part = Object.keys(LIMBS).find((p) => LIMBS[p].test(name)); if (held > .6 && part) points.push([mesh, i, `${/Left/.test(name) ? 'left' : /Right/.test(name) ? 'right' : ''} ${part}`.trim()]);
    }
  });
  const heights = (id, t) => {
    pose(t, id, ALL_LESSONS[id].motion(t)); model.updateMatrixWorld(true); const out = {}, v = new THREE.Vector3();
    for (const [mesh, i, k] of points) { const y = (mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y - floor) * 100; if (!(out[k] < y)) out[k] = y; }
    return out;
  };
  return { model, pose, floor, heights };
}
export const both = (...parts) => parts.flatMap((p) => [`left ${p}`, `right ${p}`]);
export const FLOOR = { 'y1-cat-cow': both('hand', 'knee', 'foot', 'ball'), 'y1-child': [...both('hand', 'knee', 'foot', 'ball'), 'head'], 'y1-cobra': both('hand', 'thigh', 'knee', 'foot', 'ball'), 'y1-down-dog': both('hand', 'ball') };

export const holdsRight = ({ heights: high }, over) => {
  const bad = [];
  for (const l of Object.values(ALL_LESSONS)) for (const [from, to] of l.holds || []) {
    const t = (from + to) / 2, m = l.motion(t), h = high(l.id, t); let rest = FLOOR[l.id] || both('ball', 'foot');
    if (m.tree?.left > .5) rest = rest.filter((p) => !p.startsWith('left')); if (m.tree?.right > .5) rest = rest.filter((p) => !p.startsWith('right'));
    if (m.lunge?.back) rest = rest.filter((p) => p !== `${m.lunge.front === 'left' ? 'right' : 'left'} foot`); // 弓箭步: the back heel is up
    if (m.sideSquat?.toes > .5) rest = rest.filter((p) => p !== `${m.sideSquat.left ? 'right' : 'left'} ball`); // 側蹲式, all the way down: the straight leg is on its heel, the toes up
    for (const p of rest) if (h[p] > over) bad.push(`${l.id} ${t}s: ${p} ${h[p].toFixed(1)} cm over the mat`);
    for (const [p, y] of Object.entries(h)) if (y < -2.5) bad.push(`${l.id} ${t}s: ${p} ${(-y).toFixed(1)} cm into the mat`);
  }
  return bad;
};
