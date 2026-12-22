// 現在用力 (#1498, the person, 2026-12-21: 「都要」 — the app shows it too, e.g. 「現在主要用到的肌肉」): the body simulator on the
// coach as she is now, the muscles working hardest and how hard, a line of the hint bar's lesson turns (devices/bars/hint.js).
import { simulate } from './simulator.js?v=0.20.2';
import { skinLow } from './mass.js?v=0.20.2';

export const DEFAULT_WEIGHT_KG = 55, EFFORT_MS = 500, EFFORT_AT = 20, STRETCH_AT = 60;
/** The muscles at work in words: those at EFFORT_AT % of their strength or more, the hardest first, two at most ('': resting). */
export function effortText(result) {
  const m = (result?.muscles || []).filter((x) => x.percent >= EFFORT_AT).slice(0, 2);
  // 伸展: the muscles pulled long (#1498 B), the most stretched two, each named once (left and right are one).
  const s = [...new Set((result?.stretch || []).filter((x) => x.percent >= STRETCH_AT).map((x) => x.muscle))].slice(0, 2);
  return [m.length ? '現在用力：' + m.map((x) => `${x.joint}${x.muscle}（${x.level}）`).join('、') : '', s.length ? '伸展：' + s.join('、') : ''].filter(Boolean).join('　');
}
/** positions(name) → her bone's [x, y, z] in her stage (y up); floor: the stage's floor height. Worked out at most every EFFORT_MS,
 *  once for both: the words (called) and what is drawn on her (.result(), marks.js; null where it could not be worked out). */
export function createEffort({ positions, floor, weightKg = () => DEFAULT_WEIGHT_KG, now = () => performance.now() }) {
  let at = -Infinity, text = '', result = null;
  const work = () => {
    const t = now(); if (t - at < EFFORT_MS) return; at = t;
    try { result = simulate(positions, { floor: floor(), weightKg: weightKg() }); text = effortText(result); } catch { text = ''; result = null; }
  };
  return Object.assign(() => { work(); return text; }, { result: () => { work(); return result; } });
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
