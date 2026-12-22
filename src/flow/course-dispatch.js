import { reducePlayback, courseFrame } from '../coach/lesson/course.js?v=0.19.165';

// The lesson's one way to change: an action goes through reducePlayback, and every action but the clock's tick is kept
// with who did it (issue 420: the full test prints the last 30 when a lesson does not end) and written to the activity log.
// Moved out of app.js (#1785) so tests/app-wiring.test.js runs it.
// state: the playback state (changed in place); record(type, data); after(action): sync the bars and her voice;
// speedButtons(): the [data-speed] buttons; page: { hidden(), now(), probe() } (probe: keep where it came from).
export function createCourseDispatch({ state, record, after = () => {}, speedButtons = () => [], page }) {
  const actions = [];
  function dispatch(action) {
    Object.assign(state, reducePlayback(state, action));
    if (action.type !== 'tick') {
      const hidden = page.hidden();
      actions.push({ at: Math.round(page.now()), type: action.type, by: action.by || null, playing: state.playing, hidden: hidden || undefined,
        ...(page.probe() ? { stack: new Error().stack.split('\n').slice(2, 9).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' | ') } : {}) });
      if (actions.length > 30) actions.shift();
      record('course', { phase: action.type, lesson: courseFrame(state.time).lesson.id, ...(action.by ? { by: action.by } : {}), ...(hidden ? { hidden: true } : {}) });
    }
    if (action.type === 'speed') speedButtons().forEach((button) => button.setAttribute('aria-pressed', Number(button.dataset.speed) === state.speed));
    after(action);
  }
  return { dispatch, actions: () => actions.slice() };
}
