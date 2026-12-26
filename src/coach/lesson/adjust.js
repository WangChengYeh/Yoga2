// Her joints moved one by one, on top of a pose (issue 2477; ChengYeh, 2026-12-26: an expert says what is wrong, the AI moves Luna's skeleton until the expert is
// content, and that becomes a lesson). A list of steps, done in their order: { joint, toward, degrees }. The same list is written in a course pack
// (courses/pack.js 「adjust」). Pure: what the bones do with it is rig.js's.
//   toward  the far end of that part goes that way (forward, back, left, right, up, down), however the part stands now, and no farther than there;
//           trunk: all of her above the hip joints, the pelvis with it, over legs that keep their place; waist and chest bend the back alone
//           turn_left, turn_right: about its own length (the head: she looks to her left); curl, open: the fingers
// left and right in a lesson are the person's own, as everything in it (course.js 鏡子跟練); Luna does it with her other side.
const BOTH = ['collar', 'arm', 'elbow', 'wrist', 'fingers', 'hip', 'knee', 'ankle', 'toes'];
export const JOINTS = Object.freeze(['trunk', 'waist', 'chest', 'neck', 'head', ...['left', 'right'].flatMap(s => BOTH.map(j => `${s}_${j}`))]);
export const TOWARD = Object.freeze(['forward', 'back', 'left', 'right', 'up', 'down', 'turn_left', 'turn_right', 'curl', 'open']);
export const MOST = 40; // steps on one pose
const other = s => (s.includes('left') ? s.replace('left', 'right') : s.includes('right') ? s.replace('right', 'left') : s);
/** The same for the mirror image of her. */
export const mirrorAdjust = list => list.map(a => ({ ...a, joint: other(a.joint), toward: other(a.toward) }));
/** On the way from one pose to the next: what is left of the one, then as much of the other as it is there. */
export function mixAdjust(from = [], to = [], k = 1) {
  if (!from.length && !to.length) return undefined; const same = from.length === to.length && from.every((a, i) => a.joint === to[i].joint && a.toward === to[i].toward);
  if (same) return from.map((a, i) => ({ ...a, degrees: a.degrees + (to[i].degrees - a.degrees) * k }));
  const part = (list, share) => (share > 0 ? list.map(a => ({ ...a, degrees: a.degrees * share })) : []); return [...part(from, 1 - k), ...part(to, k)];
}
/** What is wrong with a step, in words, or null. */
export function wrongAdjust(a) {
  if (!a || typeof a !== 'object') return '要寫成 { joint, toward, degrees }';
  if (!JOINTS.includes(a.joint)) return `joint 要是 ${JOINTS.join('、')} 其中一個`; if (!TOWARD.includes(a.toward)) return `toward 要是 ${TOWARD.join('、')} 其中一個`;
  if (/^(curl|open)$/.test(a.toward) !== /_fingers$/.test(a.joint)) return 'curl 和 open 是手指用的，手指也只能用這兩個';
  return Number.isFinite(a.degrees) && a.degrees > 0 && a.degrees <= 180 ? null : 'degrees 要是 0 到 180 度，往另一邊就換 toward';
}
/** A motion with these joint turns, or with none at all. */
export const mixless = ({ adjust: _, ...motion }, list) => (list.length ? { ...motion, adjust: list } : motion);
/** What is being tried on her now: one place in one lesson, while it stands still there. A list of joint turns and of places ({ part, to }: pose-places.js,
 *  whose placed() is given), in their order. */
export function createPoseDraft({ placed = m => m } = {}) {
  let at = null, list = []; const here = (id, time) => at !== null && at.id === id && Math.abs(at.time - time) < .02;
  return {
    get list() { return list.map(a => ({ ...a })); }, get at() { return at && { ...at }; }, here,
    add(id, time, step) { if (!here(id, time)) { at = { id, time }; list = []; } if (list.length >= MOST) return false; list.push(step.part ? { part: step.part, to: step.to } : { joint: step.joint, toward: step.toward, degrees: step.degrees }); return true; },
    undo(n = 1) { const had = list.length; list = list.slice(0, Math.max(0, had - n)); return had - list.length; },
    clear() { at = null; list = []; },
    /** Her motion there with it. */
    on(motion, id, time) { return list.length && here(id, time) ? list.reduce((m, a) => (a.part ? placed(m, a) : { ...m, adjust: [...(m.adjust || []), a] }), motion) : motion; },
  };
}
