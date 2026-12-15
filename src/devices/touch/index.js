// 觸控 (docs/MODULES.md, issue 584): fingers, the mouse and keys come in through here. Nothing else in src/
// listens for pointer, wheel or touch events, or for clicks and keys on the whole page.
//   lesson-gestures.js   the lesson's pinch, wheel and double tap on the stage
//   show-gestures.js     a show's drag and pinch on the stage
//   onStageTap           a tap on the 3D picture, as −1…1 across and up
//   onDocument           a click, a press or a key anywhere on the page (closing a panel, the first tap for sound)
// A button's own click stays with whoever shows the button.
export { setupCameraGestures, GESTURE_ZOOM } from './lesson-gestures.js?v=0.17.71';
export { setupShowGestures } from './show-gestures.js?v=0.17.71';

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

/** A tap: down and up within this many pixels and milliseconds. */
export const TAP = Object.freeze({ px: 12, ms: 500 });

/**
 * A tap on the stage: handler(x, y) with −1…1 across and up, as the 3D reads the screen. Returns its removal.
 * Issue 625 (「按不到關卡、會移動」, iPhone, iOS 27): the bundle had every touch on the town (the camera saw each one
 * start and end) and not one tap. A tap is told here from the finger itself (pointerdown and pointerup close in place
 * and time) instead of waiting for the browser's click, which does not always come after the camera took the pointer;
 * a click right after a tap seen that way is the same tap and is not counted twice.
 */
export function onStageTap(element, handler, { now = () => performance.now() } = {}) {
  const at = (x, y, event) => { const r = element.getBoundingClientRect(); handler(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, event); };
  const downs = new Map(); let tappedAt = -Infinity;
  const down = event => { if (event.isPrimary === false) { downs.clear(); return; } downs.set(event.pointerId, { x: event.clientX, y: event.clientY, t: now() }); };
  const up = event => {
    const d = downs.get(event.pointerId); downs.delete(event.pointerId);
    if (!d || downs.size || now() - d.t > TAP.ms || Math.hypot(event.clientX - d.x, event.clientY - d.y) > TAP.px) return;
    tappedAt = now(); at(event.clientX, event.clientY, event);
  };
  const cancel = event => downs.delete(event.pointerId);
  const click = event => { if (now() - tappedAt < 700) return; at(event.clientX, event.clientY, event); };
  element.addEventListener('pointerdown', down, true); element.addEventListener('pointerup', up, true);
  element.addEventListener('pointercancel', cancel, true); element.addEventListener('click', click);
  return () => { element.removeEventListener('pointerdown', down, true); element.removeEventListener('pointerup', up, true); element.removeEventListener('pointercancel', cancel, true); element.removeEventListener('click', click); };
}

/**
 * Whose the fingers on the stage are now. who() names the owner ('lesson', 'map', 'show'): the same answer the stage
 * camera follows, so a drag never moves two things. Each set of gestures asks `is(its name)` before it reacts.
 */
export function createStageOwner(who = () => null) {
  return { get owner() { return who(); }, is: name => who() === name };
}
