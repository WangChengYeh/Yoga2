// 觸控 (docs/MODULES.md, issue 584): fingers, the mouse and keys come in through here. Nothing else in src/
// listens for pointer, wheel or touch events, or for clicks and keys on the whole page.
//   lesson-gestures.js   the lesson's pinch, wheel and double tap on the stage
//   show-gestures.js     a show's drag and pinch on the stage
//   onStageTap           a tap on the 3D picture, as −1…1 across and up
//   onDocument           a click, a press or a key anywhere on the page (closing a panel, the first tap for sound)
// A button's own click stays with whoever shows the button.
export { setupCameraGestures, GESTURE_ZOOM } from './lesson-gestures.js?v=0.17.66';
export { setupShowGestures } from './show-gestures.js?v=0.17.66';

const PAGE = new Set(['click', 'pointerdown', 'keydown', 'touchend']);
let taps = 0;
/** The person has tapped, clicked or pressed something on the page since it loaded (seen through onDocument). */
export const touched = () => taps > 0;

/** A listener on the whole page. Returns its removal. */
export function onDocument(document, type, handler, options) {
  if (!PAGE.has(type)) throw new Error(`touch: ${type} is not a page-wide event`);
  const seen = event => { if (type !== 'keydown') taps += 1; return handler(event); };
  document.addEventListener(type, seen, options);
  return () => document.removeEventListener(type, seen, options);
}

/** A tap on the stage: handler(x, y) with −1…1 across and up, as the 3D reads the screen. Returns its removal. */
export function onStageTap(element, handler) {
  const tap = event => {
    const r = element.getBoundingClientRect();
    handler(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1, event);
  };
  element.addEventListener('click', tap);
  return () => element.removeEventListener('click', tap);
}

/**
 * Whose the fingers on the stage are now. who() names the owner ('lesson', 'map', 'show'): the same answer the stage
 * camera follows, so a drag never moves two things. Each set of gestures asks `is(its name)` before it reacts.
 */
export function createStageOwner(who = () => null) {
  return { get owner() { return who(); }, is: name => who() === name };
}
