// A pose, a lesson and a course back into the words of a course pack (issue 2477): what pack.js reads, written. So that a course that is there, one written in
// code too, can be taken down, changed and brought back, and a pose moved on Luna becomes a lesson.
import { stand } from './kit.js?v=0.21.39';
import { PACK_FORMAT } from './pack.js?v=0.21.39';

const deg = r => +(r * 180 / Math.PI).toFixed(2), num = v => +v.toFixed(3);
/** A lesson's motion at one moment as a pack's pose: every field, over 「stand」. */
export function writePose(motion) {
  const m = { ...stand, ...motion }, side = k => { const s = m[k] ?? { arm: m.armAngle, forearm: m.armAngle }; return { arm: deg(s.arm), forearm: deg(s.forearm ?? s.arm), forward: num(s.depth ?? m.depth ?? 0), forearmForward: num(s.forearmDepth ?? s.depth ?? m.depth ?? 0) }; };
  const out = { left: side('left'), right: side('right') };
  for (const k of ['fold', 'twist', 'knee', 'shin', 'lean', 'tilt', 'chest']) if (m[k]) out[k] = deg(m[k]);
  if (m.legSpread) out.legs = deg(m.legSpread); if (m.palm) out.palms = num(m.palm * 90); if (m.feet?.left || m.feet?.right) out.feet = { left: deg(m.feet.left), right: deg(m.feet.right) };
  if (m.tree?.left || m.tree?.right) out.tree = m.tree.left > m.tree.right ? 'left' : 'right'; if (m.behind?.left || m.behind?.right) out.behind = { left: num(m.behind.left), right: num(m.behind.right) };
  for (const leg of ['left', 'right']) if (m.raise?.[leg]?.thigh || m.raise?.[leg]?.knee) out.raise = { leg, thigh: deg(m.raise[leg].thigh), knee: deg(m.raise[leg].knee) };
  for (const leg of ['left', 'right']) if (m.sideSquat?.[leg]) out.sideSquat = { leg, down: deg(m.sideSquat[leg]), heel: m.sideSquat.toes > .5 };
  if (m.lunge?.stride || m.lunge?.back) out.lunge = { front: m.lunge.front, stride: deg(m.lunge.stride), wide: Boolean(m.lunge.wide), ...(m.lunge.wide ? {} : { back: deg(m.lunge.back || 0) }) };
  if (m.floor?.on) out.floor = Object.fromEntries(Object.entries(m.floor).filter(([k]) => k !== 'on' && k !== 'plant').map(([k, v]) => [k, num(v)])); if (m.adjust?.length) out.adjust = m.adjust.map(a => ({ ...a, degrees: +a.degrees.toFixed(1) }));
  return out;
}
const cut = (text, most) => { const t = String(text || '').trim(); return [...t].length <= most ? t : `${[...t].slice(0, most - 1).join('')}…`; };
/** A lesson as a pack writes it: a step from each spoken line to the next, with the pose she has come to by then. */
export function writeLesson(l, id = l.id) {
  const starts = l.guidance.map(([t]) => t), steps = starts.map((from, i) => {
    const to = starts[i + 1] ?? l.duration, hold = l.holds.some(([a, b]) => a <= from + .01 && b >= to - .01), end = Math.max(from, to - .01), cue = l.cue(from + .01, (to - from) / 2);
    return { state: hold ? 'HOLD' : i === 0 ? 'SETUP' : to >= l.duration - .01 ? 'TRANSITION' : 'MOVEMENT', seconds: Math.max(1, Math.min(120, +(to - from).toFixed(1))), pose: writePose(l.motion(hold ? (from + to) / 2 : end)), show: cut(cue.cue || l.guidance[i][1], 120), say: cut(l.guidance[i][1], 20) };
  });
  return { id, name: cut(l.name, 20), ...(l.also?.length ? { also: [...l.also] } : {}), english: l.english, description: cut(l.description, 80), tip: cut(l.tip, 200), ...Object.fromEntries(['breath', 'muscle', 'caution', 'poseCue'].filter(k => l[k]).map(k => [k, cut(l[k], { breath: 30, muscle: 30, caution: 80, poseCue: 40 }[k])])), ...(Number.isFinite(l.hold) ? { hold: l.hold } : {}), ...(l.anyDepth ? { anyDepth: true } : {}), steps };
}
/** A course that is written in code, as a pack of its own. Its name is another: both are in the list. */
export const writeCourse = (course, lessons) => ({ format: PACK_FORMAT, id: course.id, name: cut(`${course.name}（改）`, 40), lessons: course.lessons.map(id => writeLesson(lessons[id], id)), courses: [{ id: 'course', name: cut(`${course.name}（改）`, 20), lessons: [...course.lessons] }] });

/** The pack with a pose changed: `steps` more on top of what lesson `lessonId` has at its step `n` (0…), or `whole`, the pose itself, there and wherever that lesson has the very same pose. → how many steps it changed. */
export function movePose(pack, lessonId, n, steps, whole = null) {
  const lesson = pack.lessons.find(l => l.id === lessonId), poseOf = s => (Array.isArray(s.pose) ? s.pose.at(-1) : s.pose ?? 'stand'), was = JSON.stringify(poseOf(lesson.steps[n])), old = JSON.parse(was); pack.poses ??= {};
  let next; if (typeof old === 'string') { let i = 2; const base = old.replace(/-moved-\d+$/, ''); while (pack.poses[`${base}-moved-${i}`]) i++; next = `${base}-moved-${i}`; pack.poses[next] = whole ?? { from: old, adjust: steps }; } else next = whole ?? { ...old, adjust: [...(old.adjust || []), ...steps] };
  let changed = 0; for (const s of lesson.steps) if (JSON.stringify(poseOf(s)) === was) { s.pose = Array.isArray(s.pose) ? [...s.pose.slice(0, -1), next] : next; changed++; }
  return changed;
}
