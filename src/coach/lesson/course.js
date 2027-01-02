import { mirrorAdjust } from './adjust.js?v=0.21.39';
import { overlapped } from './overlap.js?v=0.21.39';
import { ALL_LESSONS as BUILT_IN_LESSONS, COURSES as BUILT_IN_COURSES, PACKS as BUILT_IN_PACKS } from '../../courses/index.js?v=0.21.39';
import { readPack, parsePack, savedPacks } from '../../courses/pack.js?v=0.21.39';

// Lessons and courses live in src/courses/. A standing lesson faces the phone, so the small (lite)
// Pose Landmarker on an old phone sees every joint; a floor lesson (lesson.side, issue 1464) puts the
// phone at the person's side, and is checked from the side.
// Course packs a person uploaded (kept in this browser) are added here, before anything reads the
// courses; one with a built-in pack's id replaces that pack. A pack that no longer reads is
// skipped and listed in PACK_ERRORS, so one bad file never stops the page.
export function mergePacks(texts, { courses = BUILT_IN_COURSES, lessons = BUILT_IN_LESSONS, packs = BUILT_IN_PACKS } = {}) {
  let allCourses = [...courses], allLessons = { ...lessons };
  const list = packs.map((p) => ({ id: p.id, name: p.name, builtIn: true, uploaded: false, courses: p.courses.map((c) => c.name), courseIds: p.courses.map((c) => c.id) })), errors = [];
  for (const text of texts) {
    try {
      const packId = parsePack(text)?.id, old = allCourses.filter((c) => c.pack === packId);
      const keep = allCourses.filter((c) => c.pack !== packId);
      const oldLessons = new Set(list.find((p) => p.id === packId)?.lessonIds || packs.find((p) => p.id === packId)?.lessons.map((l) => l.id) || []);
      for (const c of old) for (const id of c.lessons) if (id.startsWith(`${packId}-`)) oldLessons.add(id);
      const pack = readPack(text, { taken: { ids: new Set(keep.map((c) => c.id)), names: new Set(keep.map((c) => c.name)), lessons: new Set(Object.keys(allLessons).filter((id) => !oldLessons.has(id))) } });
      for (const id of oldLessons) delete allLessons[id];
      for (const l of pack.lessons) allLessons[l.id] = l;
      allCourses = [...keep, ...pack.courses];
      const entry = { id: pack.id, name: pack.name, builtIn: packs.some((p) => p.id === pack.id), uploaded: true, courses: pack.courses.map((c) => c.name), courseIds: pack.courses.map((c) => c.id), lessonIds: pack.lessons.map((l) => l.id) };
      const at = list.findIndex((p) => p.id === pack.id);
      if (at >= 0) list[at] = entry; else list.push(entry);
    } catch (error) {
      let id = null; try { id = JSON.parse(text)?.id ?? null; } catch {}
      errors.push({ id, message: error.message });
    }
  }
  return { courses: Object.freeze(allCourses), lessons: Object.freeze(allLessons), packs: list.map(({ lessonIds, ...p }) => Object.freeze(p)), errors };
}
const merged = mergePacks(savedPacks());
export const COURSES = merged.courses, ALL_LESSONS = merged.lessons, PACK_LIST = merged.packs, PACK_ERRORS = merged.errors;
// Checks an uploaded pack against the courses in use (as mergePacks will on the next load).
export function checkPack(text) {
  const result = mergePacks([...savedPacks(), text]);
  if (result.errors.length > merged.errors.length) throw new Error(result.errors.at(-1).message);
  return result.packs.find((p) => p.id === JSON.parse(text).id);
}
// The course is chosen by the page address (?course=basic2, &lesson=3); changing it reloads the page. A choice is carried out
// once: begunURL() marks it (the course stays the page's, the lesson goes), so a reload or an update goes back to where the
// person was (issue 787) and does not start that lesson again.
const BEGUN = 'begun';
/** → { fresh, lesson: index or null }: what the address asks to start now. */
export function pageChoice(search, count = LESSONS.length) {
  const q = new URLSearchParams(search), n = Number(q.get('lesson')), fresh = !q.has(BEGUN) && (q.has('course') || q.has('lesson'));
  return { fresh, lesson: fresh && Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : null };
}
export function begunURL(href) { const url = new URL(href); url.searchParams.delete('lesson'); url.searchParams.set(BEGUN, '1'); return url.href; }
/** The page anew in the other language (issue 2866): the lesson she is in is started again there, not the course from its beginning. */
export function lessonURL(href, index) { const url = new URL(href); url.searchParams.delete(BEGUN); url.searchParams.set('lesson', String(index + 1)); return url.href; }
/** The address of a course chosen now, from this one; null: the first course. */
export function courseURL(href, course = null) { const url = new URL(href); for (const k of ['course', 'lesson', BEGUN]) url.searchParams.delete(k); if (course) url.searchParams.set('course', course); return url.href; }
const requested = typeof globalThis.location?.search === 'string' ? new URLSearchParams(globalThis.location.search).get('course') : null;
/** The course where none is asked for: the first of the pack the person (or their AI) put in last (ChengYeh, 2026-12-26: 「如果使用者已经有新课，我们 default 就用新课」);
 *  the app's own stay in the list, to be chosen. */
export const firstCourse = ({ courses, packs }, saved = savedPacks()) => {
  const last = saved.map((t) => { try { return JSON.parse(t).id; } catch { return null; } }).reverse().map((id) => packs.find((p) => p.uploaded && p.id === id)).find(Boolean);
  return courses.find((c) => c.id === last?.courseIds[0]) || courses[0];
};
const PAGE_COURSE = COURSES.find((course) => course.id === requested) || firstCourse(merged);
// The course in use. A level of 娛樂模式 swaps in its own lessons for a while (useCourse) and
// puts the page's course back after; importers read these live, so they follow the swap.
export let COURSE = PAGE_COURSE;
export let LESSONS = Object.freeze(COURSE.lessons.map((id) => ALL_LESSONS[id]));
export let COURSE_DURATION = LESSONS.reduce((sum, lesson) => sum + lesson.duration, 0);
// course: { id, name, lessons: [lesson id] } (not in COURSES, so not offered by voice); null: the page's course.
/** Told on the screen when the course is over. A course that another follows (Full Class) says which comes, not that the day is done (issue 2643); done(): null once that is off. */
export const doneWords = () => COURSE.done?.() || '今天的練習完成了，可以休息或再練一次。';
export function useCourse(course = null) {
  const next = course || PAGE_COURSE;
  for (const id of next.lessons) if (!ALL_LESSONS[id]) throw new Error(`Unknown movement: ${id}`);
  COURSE = next;
  LESSONS = Object.freeze(next.lessons.map((id) => ALL_LESSONS[id]));
  COURSE_DURATION = LESSONS.reduce((sum, lesson) => sum + lesson.duration, 0);
  return COURSE;
}
// Which course this is: a course a level, the Tour or Yoga teaches is one of COURSES under a name of its own, `from` saying
// which (issue 1401). The course menu lists every course, always, with this one open.
export const courseOf = (course = COURSE) => course?.from || course?.id;
export const menuCourses = (course = COURSE, courses = COURSES) => courses.some(c => c.id === courseOf(course)) ? courses : [...courses, course];
export const lessonStart = (index) => LESSONS.slice(0, index).reduce((sum, lesson) => sum + lesson.duration, 0);
const clamp = (time, duration) => Math.max(0, Math.min(duration, Number.isFinite(time) ? time : 0));

// The coach's pose for a lesson at a time (see the lesson's motion()).
// Each part a moment behind the one that leads it (overlap.js): the timing only, the poses are the lesson's.
const smooth = new WeakMap();
// 鏡子跟練 (the person, 2026-12-21: 「教練向右=教練的左手，我的向右，我的影像的mirror」): the person follows Luna as their own mirror
// image. A lesson's motion and its words are the person's own left and right (右手: the person's right hand); Luna, who
// faces them, does it with her other side, so she moves to the same side of the screen as the person does in the camera's
// mirror picture. coachMotionAt is what Luna does: motionAt with left and right changed over. A floor lesson is filmed
// from the side and is not turned round.
export function mirrorMotion(m) {
  if (!m) return m;
  const o = { ...m };
  for (const k of ['left', 'right']) if (m.left || m.right) o[k] = m[k === 'left' ? 'right' : 'left'];
  for (const k of ['feet', 'tree', 'raise', 'behind', 'sideSquat']) if (m[k]) o[k] = { ...m[k], left: m[k].right, right: m[k].left };
  for (const k of ['lean', 'twist', 'tilt']) if (m[k]) o[k] = -m[k];
  if (m.adjust) o.adjust = mirrorAdjust(m.adjust);
  if (m.lunge) o.lunge = { ...m.lunge, front: m.lunge.front === 'left' ? 'right' : m.lunge.front === 'right' ? 'left' : m.lunge.front };
  return o;
}
// One answer for the whole lesson (lesson.side, as the comparison asks it): by the moment, a lesson that stands and then lies down
// had her change her front foot halfway and the person judged against the wrong side.
export const coachMotionAt = (id, time) => ALL_LESSONS[id]?.side ? motionAt(id, time) : mirrorMotion(motionAt(id, time));
export function motionAt(id, time) {
  const lesson = ALL_LESSONS[id];
  if (!lesson) throw new Error(`Unknown movement: ${id}`);
  if (!smooth.has(lesson)) smooth.set(lesson, overlapped(t => lesson.motion(clamp(t, lesson.duration)), lesson.duration));
  return smooth.get(lesson)(clamp(time, lesson.duration));
}
// How far the coach turns to her side for a pose (radians). A fold, a squat or a front-back lunge
// is depth, and from the front it looks like standing (the person, 2026-12-12: 「就我们 default 的 JSON
// 档就出问题了啊」, the coach seen from the front in 站姿前彎): she turns up to 55° so its shape shows,
// by how deep the pose is, and back as she comes up. Arms, side bends, twists and the wide lunge read
// from the front and keep her facing it. The camera check compares joint angles, not the picture,
// so it does not change.
const DEG = Math.PI / 180;
export const SIDE_TURN = 55 * DEG;
// On the floor (下犬式、貓牛式…, issue 1464) the phone is at the person's side, so the coach turns all the way: 90°.
export const FLOOR_TURN = 90 * DEG;
export function coachTurn(motion) {
  const floor = FLOOR_TURN * Math.max(0, Math.min(1, motion?.floor?.on || 0)); // going down from a lunge she turns on, she does not turn back first
  const lunge = motion?.lunge && !motion.lunge.wide ? (motion.lunge.stride || 0) / (30 * DEG) : 0;
  const depth = Math.max((motion?.fold || 0) / (45 * DEG), (motion?.knee || 0) / (45 * DEG), lunge);
  return Math.max(floor, SIDE_TURN * Math.max(0, Math.min(1, depth)));
}
// Where her feet go wider than the mat (戰士二式, 三角式: 1.2 m apart, the mat 72 cm wide), it lies across, so both stand on it (#1906).
const HALF_HIPS = .11, LEG = .8, HALF_MAT = .36, HALF_FOOT = .06, across = new Map();
export function matAcross(id) {
  const lesson = ALL_LESSONS[id]; if (!lesson) return false;
  if (across.get(id)?.lesson !== lesson) across.set(id, { lesson, is: !lesson.side && (lesson.holds || []).some(([from, to]) => { const m = motionAt(id, (from + to) / 2); return HALF_HIPS + LEG * Math.sin(Math.max(m.legSpread || 0, m.lunge?.wide ? m.lunge.stride || 0 : 0)) > HALF_MAT - HALF_FOOT; }) });
  return across.get(id).is;
}
export function cueAt(id, time) { return ALL_LESSONS[id].cue(time); }

export function courseFrame(time) {
  const t = clamp(time, COURSE_DURATION);
  let start = 0;
  for (let index = 0; index < LESSONS.length; index++) {
    const lesson = LESSONS[index];
    if (t < start + lesson.duration || index === LESSONS.length - 1) {
      const localTime = t - start;
      return { index, lesson, localTime, remaining: Math.max(0, lesson.duration - localTime), complete: t === COURSE_DURATION, get done() { return doneWords(); }, ...cueAt(lesson.id, localTime) };
    }
    start += lesson.duration;
  }
}

// The first of a floor lesson's written steps that begins down on the mat, and the last: there she gets up (seconds of the lesson; null: not a floor lesson).
const downs = new WeakMap(), rounded = m => JSON.stringify(m, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : v);
function downOf(lesson) {
  if (!lesson?.side || !lesson.stepsAt) return null;
  if (!downs.has(lesson)) {
    const times = lesson.stepsAt.map(([from]) => from).filter(t => lesson.motion(t).floor?.on === 1);
    downs.set(lesson, times.length ? { first: times[0], last: times.at(-1) } : null);
  }
  return downs.get(lesson);
}
/** One floor lesson after another (issue 2630): the phone stands at the mat's side already and the person is down, so she does not stand up and have the phone put down
 *  again. { at, to } (seconds of the course): from where she would stand up to where the next one is down too, in the same pose; null: the next one begins at its beginning,
 *  and so does one that is asked for by itself. */
export function stayDown(index) {
  const [now, next] = [LESSONS[index], LESSONS[index + 1]], a = downOf(now), b = downOf(next);
  if (!a || !b || rounded(now.motion(a.last)) !== rounded(next.motion(b.first))) return null;
  return { at: lessonStart(index) + a.last, to: lessonStart(index + 1) + b.first };
}

/** 「跳過」, 「下一個動作」 while she is down on the mat for one floor lesson of a row: the next one begins where the person is, on the floor. null: from its beginning. */
export function nextOnFloor(time) { const { index, lesson, localTime } = courseFrame(time), down = stayDown(index); return down && time <= down.at && localTime >= downOf(lesson).first ? down.to : null; }
/** The second of the course she is at, so many seconds of the course from now, the way she goes: over what stayDown() leaves out. */
export function laterAt(time, by) { const on = time + by, down = stayDown(courseFrame(time).index); return down && time <= down.at && on > down.at ? down.to + on - down.at : on; }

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
      const on = clamp(state.time + action.delta * state.speed, COURSE_DURATION), down = stayDown(courseFrame(state.time).index), time = down && state.time <= down.at && on > down.at ? down.to : on;
      return { ...state, time, playing: time < COURSE_DURATION };
    }
    default: return state;
  }
}
export function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
