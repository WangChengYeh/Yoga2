// The steps of one level (docs/PLAY_LEVELS.md): map → enter → show → to-mat → lesson → result.
// A pure reducer; play-levels.js does what each step needs (scene, coach, course, sound).
// The renovation game (level 8) sends her to the mat mid-game for a real yoga lesson and
// comes back to the show afterwards: 'game-yoga' marks the return, 'lesson-done' honours it.
export const PHASES = Object.freeze(['map', 'enter', 'show', 'to-mat', 'lesson', 'result']);
export const initialLevelState = () => Object.freeze({ phase: 'map', level: null });

export function reduceLevel(state, event, { order = [], isOpenAt = () => true } = {}) {
  const at = id => order.findIndex(level => level.id === id);
  const go = id => {
    const index = at(id);
    return index >= 0 && isOpenAt(index) ? Object.freeze({ phase: 'enter', level: id }) : state;
  };
  switch (event.type) {
    case 'go': return state.phase === 'map' || state.phase === 'result' ? go(event.id) : state;
    case 'entered': return state.phase === 'enter' ? Object.freeze({ ...state, phase: order[at(state.level)]?.show ? 'show' : 'to-mat' }) : state;
    case 'show-done': case 'skip': return state.phase === 'show' ? Object.freeze({ phase: 'to-mat', level: state.level }) : state;
    case 'game-yoga': return state.phase === 'show' ? Object.freeze({ ...state, phase: 'to-mat', returnToShow: true }) : state;
    case 'at-mat': return state.phase === 'to-mat' ? Object.freeze({ ...state, phase: 'lesson' }) : state;
    case 'lesson-done': return state.phase === 'lesson'
      ? Object.freeze({ phase: state.returnToShow ? 'show' : 'result', level: state.level }) : state;
    case 'again': return state.phase === 'result' ? Object.freeze({ phase: 'to-mat', level: state.level }) : state;
    case 'next': {
      if (state.phase !== 'result') return state;
      const next = order[at(state.level) + 1];
      return next ? go(next.id) : Object.freeze({ phase: 'map', level: null });
    }
    case 'map': return Object.freeze({ phase: 'map', level: null });
    default: return state;
  }
}
