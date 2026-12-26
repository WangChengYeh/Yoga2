import { ROOMS } from '../coach/roam/level-layout.js?v=0.20.112';
// The steps of one level (docs/PLAY_LEVELS.md): map → enter → show → to-mat → lesson → result.
// A room (kind 'wardrobe', the Cosplay 館; 'company', the 建築公司; level-layout.js ROOMS) has no show and no lesson: map → enter → choose, and out to the map.
// A show that asks (show-kit/play.js) may send her to the mat in the middle ('game-lesson') and goes on after the lesson;
// with that lesson done ('taught') its end is the level's end. 'replay' plays such a show again.
// A pure reducer; play-levels.js does what each step needs (scene, coach, course, sound).
export const PHASES = Object.freeze(['map', 'enter', 'show', 'to-mat', 'lesson', 'result', 'choose']);
export const initialLevelState = () => Object.freeze({ phase: 'map', level: null });

export function reduceLevel(state, event, { order = [], isOpenAt = () => true } = {}) {
  const at = id => order.findIndex(level => level.id === id);
  const go = id => {
    const index = at(id);
    return index >= 0 && isOpenAt(index) ? Object.freeze({ phase: 'enter', level: id }) : state;
  };
  switch (event.type) {
    case 'go': return state.phase === 'map' || state.phase === 'result' ? go(event.id) : state;
    case 'entered': return state.phase === 'enter' ? Object.freeze({ ...state, phase: ROOMS.includes(order[at(state.level)]?.kind) ? 'choose' : order[at(state.level)]?.show ? 'show' : 'to-mat' }) : state;
    case 'show-done': case 'skip': return state.phase === 'show' ? Object.freeze({ ...state, phase: state.taught ? 'result' : 'to-mat' }) : state;
    case 'game-lesson': return state.phase === 'show' ? Object.freeze({ ...state, phase: 'to-mat', back: true }) : state;
    case 'replay': return state.phase === 'result' || state.phase === 'show' ? Object.freeze({ phase: 'show', level: state.level }) : state;
    case 'at-mat': return state.phase === 'to-mat' ? Object.freeze({ ...state, phase: 'lesson' }) : state;
    case 'lesson-done': return state.phase !== 'lesson' ? state : state.back ? Object.freeze({ phase: 'show', level: state.level, taught: true }) : Object.freeze({ ...state, phase: 'result' });
    case 'again': return state.phase === 'result' ? Object.freeze({ ...state, phase: 'to-mat' }) : state;
    case 'next': {
      if (state.phase !== 'result') return state;
      const next = order[at(state.level) + 1];
      return next ? go(next.id) : Object.freeze({ phase: 'map', level: null });
    }
    case 'map': return state.phase === 'map' ? state : initialLevelState(); // asked again on the way out: the way out goes on (begun anew, it stopped in the dark)
    default: return state;
  }
}
