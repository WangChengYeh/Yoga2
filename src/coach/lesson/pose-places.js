// Usual places for her arms, legs, waist and head, one word each (issue 2544; 「想讓教練把右手放下來」 took nine turns of single joints, and the palm faced
// out). A place is written in the fields a lesson's pose has (courses/kit.js stand), not in joint turns: so the shoulder, the elbow and the palm come with
// the arm, and the rig keeps her soles on the mat and her weight over them, as in every lesson. Pure. left and right are her own.
import { english, tr } from '../../devices/language/index.js?v=0.21.41';
import { mixless } from './adjust.js?v=0.21.41';

const D = Math.PI / 180, both = v => ({ left: { ...v }, right: { ...v } });
const NO_RAISE = both({ thigh: 0, knee: 0 }), NO_LUNGE = { front: 'right', stride: 0, wide: 0, back: 0 };
const STANDING = { knee: 0, shin: 0, legSpread: 0, lunge: NO_LUNGE, tree: { left: 0, right: 0 }, raise: NO_RAISE, feet: { left: 0, right: 0 }, sideSquat: { left: 0, right: 0, toes: 0 } };
const UPRIGHT = { fold: 0, lean: 0, tilt: 0, twist: 0, chest: 0 };
const arm = (a, forward, forearm = a, forearmForward = forward) => ({ arm: a * D, forearm: forearm * D, depth: forward, forearmDepth: forearmForward });
const ARM = { up: arm(166, 0), side: arm(90, .06), front: arm(90, 12), hip: arm(44, -.26, -39, .29), down: arm(.12 / D, .06) };
const step = (joint, toward, degrees) => ({ joint, toward, degrees });
const HAND = { hip: side => [step(`${side}_wrist`, 'forward', 58), step(`${side}_fingers`, 'curl', 8)] }; // on the hip bone, the fingers round to the front
const LEG = {
  lift: (m, side) => ({ ...STANDING, raise: { ...NO_RAISE, [side]: { thigh: 80 * D, knee: 80 * D } } }),
  bend: (m, side) => (side ? { ...STANDING, raise: { ...NO_RAISE, [side]: { thigh: 0, knee: 80 * D } } } : { ...STANDING, legSpread: 10 * D, knee: 50 * D, shin: 24 * D, fold: Math.max(m.fold || 0, 22 * D), feet: { left: 14 * D, right: 14 * D } }),
  step_forward: (m, side) => ({ ...STANDING, lunge: { front: side, stride: 30 * D, wide: 0, back: 0 } }),
  step_back: (m, side) => ({ ...STANDING, lunge: { front: side === 'left' ? 'right' : 'left', stride: 30 * D, wide: 0, back: 0 } }),
  apart: () => ({ ...STANDING, legSpread: 18 * D }),
  straight: () => ({ ...STANDING }),
};
const WAIST = { bend_forward: { fold: 60 * D }, lean_back: { chest: 14 * D, turns: [step('waist', 'back', 16)] }, side_left: { lean: -25 * D }, side_right: { lean: 25 * D }, turn_left: { twist: 40 * D }, turn_right: { twist: -40 * D }, straight: {} };
const HEAD = { up: [step('neck', 'back', 10), step('head', 'back', 18)], down: [step('neck', 'forward', 12), step('head', 'forward', 20)], ...Object.fromEntries(['left', 'right'].flatMap(s => [[`turn_${s}`, [step('neck', `turn_${s}`, 18), step('head', `turn_${s}`, 32)]], [`tilt_${s}`, [step('neck', s, 10), step('head', s, 14)]]])), straight: [] };

/** part → the places it has, and each in words. */
export const PLACES = Object.freeze({
  arm: Object.freeze({ up: '往上舉直', side: '往旁邊平舉', front: '往前伸直', hip: '叉腰', down: '放下來' }),
  leg: Object.freeze({ lift: '抬起來', step_forward: '往前跨', step_back: '往後跨', apart: '往旁邊打開', bend: '膝蓋彎', straight: '站直' }),
  waist: Object.freeze({ bend_forward: '往前彎', lean_back: '往後仰', side_left: '往左側彎', side_right: '往右側彎', turn_left: '往左轉', turn_right: '往右轉', straight: '打直' }),
  head: Object.freeze({ up: '抬頭', down: '低頭', turn_left: '往左轉', turn_right: '往右轉', tilt_left: '往左側', tilt_right: '往右側', straight: '回正' }),
});
export const PLACED_PARTS = Object.freeze(['left_arm', 'right_arm', 'both_arms', 'left_leg', 'right_leg', 'both_legs', 'waist', 'head']);
export const ALL_PLACES = Object.freeze([...new Set(Object.values(PLACES).flatMap(Object.keys))]);
const split = part => { const m = /^(left|right|both)_(arm|leg)s?$/.exec(part); return m ? { kind: m[2], side: m[1] === 'both' ? null : m[1] } : { kind: part, side: null }; };
/** In words, her own left and right. */
export const sayPlace = ({ part, to }) => { const { kind, side } = split(part); if (english()) return `${{ arm: side ? `${side} arm` : 'arms', leg: side ? `${side} leg` : 'legs', waist: 'upper body', head: 'head' }[kind]} ${tr(PLACES[kind][to])}`; const who = { left: '左', right: '右' }[side] ?? '雙'; return `${{ arm: `${who}手`, leg: `${who}腳`, waist: '腰', head: '頭' }[kind]}${kind === 'head' && /頭/.test(PLACES.head[to]) ? `：${PLACES.head[to]}` : PLACES[kind][to]}`; };
/** What is wrong with it, in words, or null. */
export function wrongPlace({ part, to } = {}) {
  if (!PLACED_PARTS.includes(part)) return `part 要是 ${PLACED_PARTS.join('、')} 其中一個。`; const { kind, side } = split(part), has = PLACES[kind];
  if (!Object.hasOwn(has, to)) return `${part} 的 to 要是 ${Object.entries(has).map(([k, v]) => `${k}（${v}）`).join('、')} 其中一個。`;
  return kind === 'leg' && !side && ['lift', 'step_forward', 'step_back'].includes(to) ? '一次只能一隻腳：用 left_leg 或 right_leg。' : null;
}
/** The other side's: as the person sees the picture, or her mirror image. */
const other = s => s.replace(/left|right/, w => (w === 'left' ? 'right' : 'left'));
export const mirrorPlace = ({ part, to }) => ({ part: other(part), to: other(to) });
/** Her motion with that part there: what single joints of the same part had been turned is let go, the rest stays. */
export function placed(motion, { part, to }) {
  const { kind, side } = split(part), sides = side ? [side] : ['left', 'right'], m = { ...motion }; let joints, turns = [];
  if (kind === 'arm') { joints = sides.flatMap(s => ['collar', 'arm', 'elbow', 'wrist', 'fingers'].map(j => `${s}_${j}`)); for (const s of ['left', 'right']) m[s] = sides.includes(s) ? { ...ARM[to] } : m[s] ?? { arm: m.armAngle, forearm: m.armAngle, depth: m.depth, forearmDepth: m.depth }; turns = sides.flatMap(s => HAND[to]?.(s) ?? []); m.behind = { left: 0, right: 0, ...m.behind, ...Object.fromEntries(sides.map(s => [s, 0])) }; }
  else if (kind === 'leg') { joints = ['left', 'right'].flatMap(s => ['hip', 'knee', 'ankle', 'toes'].map(j => `${s}_${j}`)); Object.assign(m, LEG[to](motion, side)); }
  else if (kind === 'waist') { joints = ['trunk', 'waist', 'chest']; const { turns: more = [], ...fields } = WAIST[to]; turns = more; Object.assign(m, UPRIGHT, fields); }
  else { joints = ['neck', 'head']; turns = HEAD[to]; }
  return mixless(m, [...(motion.adjust || []).filter(a => !joints.includes(a.joint)), ...turns]);
}
