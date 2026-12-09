import { armAngleAt, phaseAt } from './motion.js';

// Every lesson is standing, facing the phone, with arms and legs apart from the
// body, so the small (lite) Pose Landmarker on an old phone sees every joint.
// holds: the windows that are judged; everything else is a transition.
const lesson = (fields) => Object.freeze({ ...fields, holds: Object.freeze(fields.holds.map(Object.freeze)) });
export const ALL_LESSONS = Object.freeze({
  reach: lesson({ id: 'reach', name: '站姿上舉伸展', english: 'Standing arm stretch', duration: 16, description: '雙臂從身側緩緩上舉，停留，再慢慢放下。', holds: [[6, 10, 'reach-hold']] }),
  side: lesson({ id: 'side', name: '左右側伸展', english: 'Standing side stretch', duration: 32, description: '雙臂上舉，依序向兩側輕輕伸展，再回到站姿。', holds: [[8, 12, 'side-right'], [20, 24, 'side-left']] }),
  open: lesson({ id: 'open', name: '展臂開胸', english: 'Standing chest opening', duration: 20, description: '雙臂向兩側展開，輕輕向後舒展，再放回身側。', holds: [[6, 14, 'open-hold']] }),
  cactus: lesson({ id: 'cactus', name: '仙人掌手臂', english: 'Cactus arms', duration: 18, description: '雙臂打開到肩膀高度，手肘彎成直角、前臂朝上，停留後放下。', holds: [[5, 13, 'cactus-hold']] }),
  alternate: lesson({ id: 'alternate', name: '左右單手上舉', english: 'Alternating arm raise', duration: 26, description: '先舉起左手，停留後放下；再換右手。另一手輕鬆放在身側。', holds: [[4, 9, 'alternate-left'], [17, 22, 'alternate-right']] }),
  star: lesson({ id: 'star', name: '星星式', english: 'Star pose', duration: 20, description: '雙腳向兩側打開，雙臂斜上舉成 V 字，像一顆星星，停留後收回。', holds: [[5, 15, 'star-hold']] }),
});
export const COURSES = Object.freeze([
  Object.freeze({ id: 'basic', name: '基本課程一', lessons: Object.freeze(['reach', 'side', 'open']) }),
  Object.freeze({ id: 'basic2', name: '基本課程二', lessons: Object.freeze(['cactus', 'alternate', 'star']) }),
]);
// The course is chosen by the page address (?course=basic2); changing it reloads the page.
const requested = typeof globalThis.location?.search === 'string' ? new URLSearchParams(globalThis.location.search).get('course') : null;
export const COURSE = COURSES.find((course) => course.id === requested) || COURSES[0];
export const LESSONS = Object.freeze(COURSE.lessons.map((id) => ALL_LESSONS[id]));
export const COURSE_DURATION = LESSONS.reduce((sum, lesson) => sum + lesson.duration, 0);
export const lessonStart = (index) => LESSONS.slice(0, index).reduce((sum, lesson) => sum + lesson.duration, 0);
const clamp = (time, duration) => Math.max(0, Math.min(duration, Number.isFinite(time) ? time : 0));
const ease = (v) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, v)))) / 2;
const DOWN = .12, UP = Math.PI - .24;
// Up, stay, down: 0 → 1 over [0, rise], 1 until hold end, back to 0 over the rest.
const rise = (t, up, stay, down) => t < up ? ease(t / up) : t < stay ? 1 : 1 - ease((t - stay) / (down - stay));
const symmetric = (arm, forearm = arm) => ({ left: { arm, forearm }, right: { arm, forearm } });

// armAngle/left/right: arm angle from hanging down, in the body's frontal plane
// (radians); forearm: the same for the forearm (equal = straight elbow).
// lean: side bend; depth: arms forward (+) or back (-); legSpread: each leg out to the side.
export function motionAt(id, time) {
  const lesson = ALL_LESSONS[id];
  if (!lesson) throw new Error(`Unknown movement: ${id}`);
  const t = clamp(time, lesson.duration), base = { lean: 0, depth: .06, legSpread: 0 };
  if (id === 'reach') { const a = armAngleAt(t); return { ...base, armAngle: a, ...symmetric(a) }; }
  if (id === 'open') {
    const amount = t < 6 ? ease(t / 6) : t < 14 ? 1 : 1 - ease((t - 14) / 6), a = DOWN + (Math.PI / 2 - DOWN) * amount;
    return { ...base, armAngle: a, depth: .06 - .3 * amount, ...symmetric(a) };
  }
  if (id === 'side') {
    const raised = t < 4 ? ease(t / 4) : t < 28 ? 1 : 1 - ease((t - 28) / 4);
    let lean = 0;
    if (t >= 4 && t < 8) lean = .28 * ease((t - 4) / 4);
    else if (t < 12 && t >= 8) lean = .28;
    else if (t < 16 && t >= 12) lean = .28 * (1 - ease((t - 12) / 4));
    else if (t < 20 && t >= 16) lean = -.28 * ease((t - 16) / 4);
    else if (t < 24 && t >= 20) lean = -.28;
    else if (t < 28 && t >= 24) lean = -.28 * (1 - ease((t - 24) / 4));
    const a = DOWN + (Math.PI - .36) * raised;
    return { ...base, armAngle: a, lean: lean || 0, ...symmetric(a) };
  }
  if (id === 'cactus') {
    // Upper arms to shoulder height while the elbows bend; forearms end pointing up.
    const amount = rise(t, 5, 13, 18), arm = DOWN + (Math.PI / 2 - DOWN) * amount, forearm = arm + (Math.PI / 2) * amount;
    return { ...base, armAngle: arm, ...symmetric(arm, forearm) };
  }
  if (id === 'alternate') {
    const left = DOWN + (UP - DOWN) * rise(t, 4, 9, 13), right = DOWN + (UP - DOWN) * rise(Math.max(0, t - 13), 4, 9, 13);
    return { ...base, armAngle: Math.max(left, right), left: { arm: left, forearm: left }, right: { arm: right, forearm: right } };
  }
  // star
  const amount = rise(t, 5, 15, 20), a = DOWN + (Math.PI * .75 - DOWN) * amount;
  return { ...base, armAngle: a, legSpread: .26 * amount, ...symmetric(a) };
}

export function cueAt(id, time) {
  if (id === 'reach') return phaseAt(time);
  if (id === 'open') {
    if (time < 6) return { label: '緩緩展臂', cue: '觀察雙臂向兩側打開，維持自然呼吸。' };
    if (time < 14) return { label: '展胸停留', cue: '雙臂微微向後，保持身體直立。' };
    return { label: '慢慢收回', cue: '將雙臂放回身側，完成這段練習。' };
  }
  if (id === 'side') {
    if (time < 4) return { label: '雙臂上舉', cue: '先回到直立，再將雙臂慢慢上舉。' };
    if (time < 12) return { label: '教練右側伸展', cue: '觀察教練向她的右側輕輕彎身，雙腳保持不動。' };
    if (time < 16) return { label: '回到中間', cue: '慢慢回正，準備換另一側。' };
    if (time < 24) return { label: '教練左側伸展', cue: '換到教練的左側，保持自然呼吸。' };
    if (time < 28) return { label: '回到中間', cue: '上半身回正，準備放下雙臂。' };
    return { label: '回到站姿', cue: '雙臂慢慢回到身側。' };
  }
  if (id === 'cactus') {
    if (time < 5) return { label: '打開手臂', cue: '上臂抬到肩膀高度，手肘彎成直角，前臂朝上。' };
    if (time < 13) return { label: '仙人掌停留', cue: '肩膀放鬆往下，手肘保持在肩膀高度，自然呼吸。' };
    return { label: '慢慢放下', cue: '手肘伸直，雙臂回到身側。' };
  }
  if (id === 'alternate') {
    if (time < 4) return { label: '舉起左手', cue: '教練舉起她的左手；請舉你自己的左手，右手放在身側。' };
    if (time < 9) return { label: '左手停留', cue: '左手往上延伸，肩膀放鬆，自然呼吸。' };
    if (time < 13) return { label: '放下左手', cue: '左手慢慢放回身側，準備換手。' };
    if (time < 17) return { label: '舉起右手', cue: '換舉你自己的右手，左手放在身側。' };
    if (time < 22) return { label: '右手停留', cue: '右手往上延伸，身體保持直立。' };
    return { label: '放下右手', cue: '右手慢慢放回身側。' };
  }
  if (time < 5) return { label: '打開成星星', cue: '雙腳向兩側踏開，雙臂斜上舉成 V 字。' };
  if (time < 15) return { label: '星星停留', cue: '雙腳踩穩，手指往外延伸，自然呼吸。' };
  return { label: '慢慢收回', cue: '雙臂放下，雙腳收回併攏站好。' };
}

export function courseFrame(time) {
  const t = clamp(time, COURSE_DURATION);
  let start = 0;
  for (let index = 0; index < LESSONS.length; index++) {
    const lesson = LESSONS[index];
    if (t < start + lesson.duration || index === LESSONS.length - 1) {
      const localTime = t - start;
      return { index, lesson, localTime, remaining: Math.max(0, lesson.duration - localTime), complete: t === COURSE_DURATION, ...cueAt(lesson.id, localTime) };
    }
    start += lesson.duration;
  }
}

// 1× normal, 慢 2× = half speed, 慢 4× = quarter speed (slow motion), 1.5× faster.
export const SPEEDS = Object.freeze([0.25, 0.5, 1, 1.5]);
export const createPlayback = () => ({ time: 0, playing: false, speed: 1 });
export function reducePlayback(state, action) {
  switch (action.type) {
    case 'toggle': return { ...state, time: state.time >= COURSE_DURATION ? 0 : state.time, playing: !state.playing };
    case 'restart': return { ...state, time: 0, playing: true };
    case 'play': return { ...state, playing: state.time < COURSE_DURATION };
    case 'repeat': return { ...state, time: state.time >= COURSE_DURATION ? 0 : lessonStart(courseFrame(state.time).index), playing: true };
    case 'pause': return { ...state, playing: false };
    case 'seek': {
      const time = clamp(action.time, COURSE_DURATION);
      return { ...state, time, playing: action.pause || time === COURSE_DURATION ? false : state.playing };
    }
    case 'speed': return SPEEDS.includes(action.speed) ? { ...state, speed: action.speed } : state;
    case 'tick': {
      if (!state.playing || !Number.isFinite(action.delta) || action.delta <= 0) return state;
      const time = clamp(state.time + action.delta * state.speed, COURSE_DURATION);
      return { ...state, time, playing: time < COURSE_DURATION };
    }
    default: return state;
  }
}
export function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
