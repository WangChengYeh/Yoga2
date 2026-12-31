import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../../src/courses/index.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';

// 皮膚形變 (issue 2060, the person: 「GLB file 形變很嚴重」): one measure for any coach's GLB, in every lesson's holds, as the app poses it.
//   import { skinCheck, skinBad } from './helpers/skin-check.js';   await skinCheck('public/models/luna-v2.glb')
// → [{ id, t, hip: { Left, Right }, knee: { Left, Right }, ankle: { Left, Right } }], one for each different hold:
//   hip: how much of its round the hip's skin keeps. The skin that the pelvis and the thigh share in the file: each point's way out
//     from the hip joint against its own at rest, the most sunken tenth. 1 as at rest; .6 lost four tenths (a notch at the outer hip, a flat
//     seat). HIP_ROUND or more is right. The front is left out: there the skin does fold (skin-outline.js looks at it). So is the inside of the thigh
//     below the joint: that is held against real women's (crotch-lump in bent-body.js, groin-fold.js), who are flatter there than she is at rest.
//   knee: how far the shin is turned about its own length against the thigh (degrees). A knee folds, it hardly turns: KNEE_TURN at most.
//   ankle: how far the shin leans over the toes (degrees; − the toes are pointed). ANKLE_LEAN at most.
// skinBad(rows) → those out of bounds, in words ([]: right).
export const HIP_ROUND = .75, KNEE_TURN = 50, ANKLE_LEAN = 42;
const name = (b) => b.name.replace(/^.*:/, ''), SIDES = ['Left', 'Right'], v = () => new THREE.Vector3(), DEG = 180 / Math.PI;
const within = (side, p) => p.y < 0 && (side === 'Left' ? -p.x : p.x) > .7 * Math.hypot(p.x, p.z);
export async function skinCheck(path) {
  const model = await loadCharacter(path); model.updateMatrixWorld(true);
  const bones = {}; model.traverse((o) => { if (o.isBone && !(name(o) in bones)) bones[name(o)] = o; });
  const at = (n) => bones[n].getWorldPosition(v()), turned = (n) => bones[n].getWorldQuaternion(new THREE.Quaternion()), long = (s) => at(`${s}UpLeg`).distanceTo(at(`${s}Leg`));
  // The hip's skin, as the file shares it out (before the rig touches its weights).
  const skin = []; model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map(name), { skinIndex, skinWeight } = mesh.geometry.attributes, hips = names.indexOf('Hips'); if (hips < 0) return;
    for (const side of SIDES) { const thigh = names.indexOf(`${side}UpLeg`), joint = at(`${side}UpLeg`), size = long(side); for (let i = 0; i < skinIndex.count; i++) {
      let a = 0, b = 0; for (let c = 0; c < 4; c++) { const j = skinIndex.getComponent(i, c), w = skinWeight.getComponent(i, c); if (j === hips) a += w; else if (j === thigh) b += w; }
      if (a < .2 || b < .2) continue; const p = mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld).sub(joint), d = p.length() / size; if (d > .15 && p.z < Math.hypot(p.x, p.z) * .5 && !within(side, p)) skin.push({ mesh, i, side, d });
    } }
  });
  const pose = prepareStandingCoach(model); pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0)); model.updateMatrixWorld(true);
  const rest = Object.fromEntries(SIDES.map((s) => { const back = turned(`${s}Foot`).invert(); return [s, { knee: turned(`${s}UpLeg`).invert().multiply(turned(`${s}Leg`)), along: bones[`${s}Foot`].position.clone().normalize(), sole: v().set(0, -1, 0).applyQuaternion(back), toes: at(`${s}ToeBase`).sub(at(`${s}Foot`)).setY(0).normalize().applyQuaternion(back) }]; }));
  const rows = [], seen = new Set();
  for (const lesson of Object.values(ALL_LESSONS)) for (const [from, to] of lesson.holds || []) {
    const t = (from + to) / 2, motion = coachMotionAt(lesson.id, t), key = JSON.stringify(motion); if (seen.has(key)) continue; seen.add(key);
    pose(t, lesson.id, motion); model.updateMatrixWorld(true); const row = { id: lesson.id, t, hip: {}, knee: {}, ankle: {} };
    for (const s of SIDES) {
      const joint = at(`${s}UpLeg`), size = long(s), out = skin.filter((p) => p.side === s).map(({ mesh, i, d }) => mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld).distanceTo(joint) / size / d).sort((a, b) => a - b); row.hip[s] = out.length ? out[Math.floor(out.length / 10)] : 1;
      const q = rest[s].knee.clone().invert().multiply(turned(`${s}UpLeg`).invert().multiply(turned(`${s}Leg`))); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      row.knee[s] = Math.abs(2 * Math.atan2(v().set(q.x, q.y, q.z).dot(rest[s].along), q.w)) * DEG;
      const shin = at(`${s}Foot`).sub(at(`${s}Leg`)), foot = turned(`${s}Foot`); row.ankle[s] = Math.atan2(-shin.dot(rest[s].toes.clone().applyQuaternion(foot)), shin.dot(rest[s].sole.clone().applyQuaternion(foot))) * DEG;
    }
    rows.push(row);
  }
  return rows;
}
export const skinBad = (rows) => rows.flatMap(({ id, t, hip, knee, ankle }) => SIDES.flatMap((s) => [
  hip[s] < HIP_ROUND && `${id} ${t}s: ${s} hip keeps ${hip[s].toFixed(2)} of its round`, knee[s] > KNEE_TURN && `${id} ${t}s: ${s} shin turned ${knee[s].toFixed(0)}° in the knee`,
  ankle[s] > ANKLE_LEAN && `${id} ${t}s: ${s} ankle folded ${ankle[s].toFixed(0)}°`]).filter(Boolean));
