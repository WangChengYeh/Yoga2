import { ALL_LESSONS, COURSES } from './courses/index.js?v=0.15.22';

// Lessons and courses live in src/courses/ (one file each). Every lesson is standing,
// facing the phone, with arms and legs apart from the body, so the small (lite) Pose
// Landmarker on an old phone sees every joint.
export { ALL_LESSONS, COURSES };
// The course is chosen by the page address (?course=basic2); changing it reloads the page.
const requested = typeof globalThis.location?.search === 'string' ? new URLSearchParams(globalThis.location.search).get('course') : null;
const PAGE_COURSE = COURSES.find((course) => course.id === requested) || COURSES[0];
// The course in use. A level of 娛樂模式 swaps in its own lessons for a while (useCourse) and
// puts the page's course back after; importers read these live, so they follow the swap.
export let COURSE = PAGE_COURSE;
export let LESSONS = Object.freeze(COURSE.lessons.map((id) => ALL_LESSONS[id]));
export let COURSE_DURATION = LESSONS.reduce((sum, lesson) => sum + lesson.duration, 0);
// course: { id, name, lessons: [lesson id] } (not in COURSES, so not offered by voice); null: the page's course.
export function useCourse(course = null) {
  const next = course || PAGE_COURSE;
  for (const id of next.lessons) if (!ALL_LESSONS[id]) throw new Error(`Unknown movement: ${id}`);
  COURSE = next;
  LESSONS = Object.freeze(next.lessons.map((id) => ALL_LESSONS[id]));
  COURSE_DURATION = LESSONS.reduce((sum, lesson) => sum + lesson.duration, 0);
  return COURSE;
}
export const lessonStart = (index) => LESSONS.slice(0, index).reduce((sum, lesson) => sum + lesson.duration, 0);
const clamp = (time, duration) => Math.max(0, Math.min(duration, Number.isFinite(time) ? time : 0));

// The coach's pose for a lesson at a time (see the lesson's motion()).
export function motionAt(id, time) {
  const lesson = ALL_LESSONS[id];
  if (!lesson) throw new Error(`Unknown movement: ${id}`);
  return lesson.motion(clamp(time, lesson.duration));
}
export function cueAt(id, time) { return ALL_LESSONS[id].cue(time); }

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
