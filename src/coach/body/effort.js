// 現在用力 (#1498, the person, 2026-12-21: 「都要」 — the app shows it too, e.g. 「現在主要用到的肌肉」): the body simulator on the
// coach as she is now, the muscles working hardest and how hard, a line of the hint bar's lesson turns (devices/bars/hint.js).
import { simulate } from './simulator.js?v=0.20.101';
import { skinLow, standFloor } from './mass.js?v=0.20.101';
export { standFloor };

export const DEFAULT_WEIGHT_KG = 55, EFFORT_MS = 500, EFFORT_AT = 20, STRETCH_AT = 60;
const OTHER = { 左: '右', 右: '左' };
/** Left and right that work as hard as each other (a fold, a squat) are one: 「左右膝腿後肌群」. Told one side at a time, two hips took two of the three places, and the
 *  left knee stood there alone for the whole of a fold that asks the same of both. */
const AS_HARD = 5; // percent of its strength
function paired(muscles) {
  const out = [];
  for (const x of muscles) {
    const other = /^[左右]/.test(x.joint) && out.find((y) => y.muscle === x.muscle && y.joint === x.joint.replace(/^[左右]/, (c) => OTHER[c]) && y.percent - x.percent < AS_HARD);
    if (other) other.joint = `左右${x.joint.slice(1)}`; else out.push({ ...x });
  }
  return out;
}
const partOf = (joint) => (/[髖膝踝]/.test(joint) ? 'legs' : /[肩肘腕]/.test(joint) ? 'arms' : joint);
/** The muscles at work in words: those at EFFORT_AT % of their strength or more, three at most ('': resting), muscles of one level sharing its word.
 *  mirrored: she is the person's mirror image (a standing lesson, lesson/course.js 鏡子跟練), so her left knee is the person's right:
 *  the words name the person's own side, as the cue does (issue 1871). What is drawn on her stays on her own side. */
export function effortText(result, { mirrored = false } = {}) {
  const side = (joint) => mirrored && !joint.startsWith('左右') ? joint.replace(/^[左右]/, (c) => OTHER[c]) : joint;
  // The two hardest, then the hardest of a part of the body not named yet: a pose is held by all of it together (三角式: the two hips and the waist).
  const all = paired((result?.muscles || []).filter((x) => x.percent >= EFFORT_AT)), m = all.slice(0, 2), named = new Set(m.map((x) => partOf(x.joint)));
  const third = all.slice(2).find((x) => !named.has(partOf(x.joint))) || all[2]; if (third) m.push(third);
  // 伸展: the muscles pulled long (#1498 B), the most stretched two, each named once (left and right are one).
  const s = [...new Set((result?.stretch || []).filter((x) => x.percent >= STRETCH_AT).map((x) => x.muscle))].slice(0, 2);
  return [m.length ? '現在用力：' + m.map((x, i) => `${x.muscle.startsWith(x.joint) ? '' : side(x.joint)}${x.muscle}${m[i + 1]?.level === x.level ? '' : `（${x.level}）`}`).join('、') : '', s.length ? '伸展：' + s.join('、') : ''].filter(Boolean).join('　');
}
/** positions(name) → her bone's [x, y, z] in her stage (y up); floor: the stage's floor height. Worked out at most every EFFORT_MS,
 *  once for both: the words (called) and what is drawn on her (.result(), marks.js; null where it could not be worked out). */
export function createEffort({ positions, floor, mirrored = () => false, weightKg = () => DEFAULT_WEIGHT_KG, now = () => performance.now() }) {
  let at = -Infinity, text = '', result = null, stood = null;
  // Somewhere else at once (the slider behind the menu): what was worked out for the pose before is not hers. Drawn on her, its circles lay 70 cm from her feet for a second.
  const spots = () => { try { const p = ['LeftFoot', 'RightFoot', 'Hips'].map((n) => positions(n)); return p.every(Array.isArray) ? p : null; } catch { return null; } };
  const jumped = () => { const was = stood; stood = spots(); return Boolean(was && stood?.some((p, i) => Math.hypot(...p.map((v, k) => v - was[i][k])) > .2)); };
  const work = (drawn = false) => {
    const t = now(), far = drawn && jumped(); if (t - at < EFFORT_MS && !far) return; at = t; stood = spots();
    try { result = simulate(positions, { floor: floor(), weightKg: weightKg() }); text = effortText(result, { mirrored: mirrored() }); } catch { text = ''; result = null; }
  };
  return Object.assign(() => { work(); return text; }, { result: () => { work(true); return result; } });
}
/** A coach model's bones in her stage, by name ending (Luna's GLB prefixes its bone names). */
export function stageBones(model, stage) {
  const bones = new Map(); let v = null;
  model.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  const find = new Map();
  const bone = (name) => {
    let b = find.get(name);
    if (!b) { for (const [n, o] of bones) if (n.endsWith(name) && (!b || n.length < b.name.length)) b = o; find.set(name, b); }
    return b;
  };
  const at = (name) => { const b = bone(name); v ??= b.position.clone(); b.getWorldPosition(v); stage.worldToLocal(v); return [v.x, v.y, v.z]; };
  // The trunk's and head's lowest skin point (mass.js SKIN), in her stage.
  at.skin = (name) => { const w = skinLow(bone(name)); if (!w) return null; v ??= bone(name).position.clone(); v.set(w[0], w[1], w[2]); stage.worldToLocal(v); return [v.x, v.y, v.z]; };
  return at;
}
