// 觸控 (docs/MODULES.md, issue 584): fingers, the mouse and keys come in through here. Nothing else in src/
// listens for pointer, wheel or touch events, or for clicks and keys on the whole page.
//   camera-gestures.js   one finger, two fingers, the wheel and a double tap on the stage: the camera, in every place
//   onStageTap           a tap on the 3D picture, as −1…1 across and up
//   onDocument           a click, a press or a key anywhere on the page (closing a panel, the first tap for sound)
//   live-input.js        a live game's drag and arrow keys
//   second-tap.js        the second tap of a double tap never presses what the first one brought under the finger
// A button's own click stays with whoever shows the button.
export { setupCameraGestures, TOUCH_FEEL } from './camera-gestures.js?v=0.21.23';
export { onLiveInput } from './live-input.js?v=0.21.23';
export { onHold, HOLD_MS } from './hold.js?v=0.21.23';
export { dropSecondTaps } from './second-tap.js?v=0.21.23';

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

import { TAP } from './taps.js?v=0.21.23';
export { TAP, createTaps } from './taps.js?v=0.21.23';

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

/**
 * Every gesture on the stage into the run log (the person, 2026-12-15: 「回報問題的資訊不夠」「觸控移動的資訊？」):
 * kind (tap, drag, long, pinch), how far (px, across and down), how long (ms) and how many fingers, as
 * touch {phase: kind, code: dx:dy:ms:fingers}. What a tap reached is written by whoever takes the tap.
 */
export function recordGestures(element, onRuntime = () => {}, { now = () => performance.now() } = {}) {
  const down = new Map(); let most = 0, start = null;
  const begin = e => { if (!down.size) { start = { x: e.clientX, y: e.clientY, t: now() }; most = 0; } down.set(e.pointerId, { x: e.clientX, y: e.clientY }); most = Math.max(most, down.size); };
  const move = e => { if (down.has(e.pointerId)) down.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const end = e => {
    if (!down.has(e.pointerId)) return; down.delete(e.pointerId);
    if (down.size || !start) return;
    const dx = Math.round(e.clientX - start.x), dy = Math.round(e.clientY - start.y), ms = Math.round(now() - start.t), far = Math.hypot(dx, dy);
    const kind = most > 1 ? 'pinch' : far <= TAP.px ? (ms <= TAP.ms ? 'tap' : 'long') : 'drag';
    onRuntime('touch', { phase: kind, code: `${dx}:${dy}:${ms}:${most}` }); start = null;
  };
  const opts = { capture: true, passive: true };
  element.addEventListener('pointerdown', begin, opts); element.addEventListener('pointermove', move, opts);
  element.addEventListener('pointerup', end, opts); element.addEventListener('pointercancel', end, opts);
  return () => { for (const [t, f] of [['pointerdown', begin], ['pointermove', move], ['pointerup', end], ['pointercancel', end]]) element.removeEventListener(t, f, opts); };
}

/**
 * How far a finger must go before it moves anything (the person, 2026-12-15: 「往上下移，移動多少以上才是移，往左移也是，
 * 如果移動太少，就是點擊」): across and up/down, in CSS pixels. Less than this in both, and the finger is a tap.
 */
export const MOVE = Object.freeze({ x: 20, y: 20 });

/**
 * The one owner of the fingers on the 3D stage. Nothing behind it (the camera's orbit, a show's drag and pinch, the
 * lesson's pinch and double tap) sees a finger until the finger is a move: across or up/down past MOVE. Then it gets a
 * press where the finger is now (so the camera does not jump by the distance already gone) and everything after it.
 * A finger lifted before that is a tap: onTap(x, y) with −1…1 across and up, and the ones behind get a press and a
 * lift in place (so a double tap still works) but no move. Two fingers are a pinch at once. Every gesture goes to the
 * run log: touch {phase: tap | drag | pinch, code: dx:dy:ms:fingers} (「觸控移動的資訊？」).
 * It listens on the stage's parent, before the stage's own listeners, and lets its own forwarded events through.
 */
export function createStageGestures({ element, onTap = () => {}, onRuntime = () => {}, move = MOVE, now = () => performance.now(), Pointer = globalThis.PointerEvent } = {}) {
  const host = element.parentElement || element, mine = new WeakSet(), fingers = new Map();
  let gesture = null; // { start: {x, y, t}, most, moved }
  // notTap: the press of a move or a pinch (issue 663, second review): taps.js behind never counts it as half a tap,
  // however short the move after it is. What a tap is, is decided here once; behind only gets real taps as taps.
  const forward = (type, e, at = e, notTap = false) => {
    if (!Pointer) return;
    const copy = new Pointer(type, { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: at.clientX ?? at.x, clientY: at.clientY ?? at.y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true });
    if (notTap) copy.yoga2NotTap = true;
    mine.add(copy); element.dispatchEvent(copy);
  };
  const block = e => { e.stopImmediatePropagation?.(); e.stopPropagation?.(); };
  const toStage = (x, y) => { const r = element.getBoundingClientRect(); return [((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1]; };
  const finish = (e, kind) => {
    const g = gesture; gesture = null; if (!g) return;
    const dx = Math.round(e.clientX - g.start.x), dy = Math.round(e.clientY - g.start.y);
    onRuntime('touch', { phase: kind, code: `${dx}:${dy}:${Math.round(now() - g.start.t)}:${g.most}` });
  };
  const down = e => {
    if (mine.has(e) || e.target !== element || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // A press for a finger already down: its lift never came (a busy phone, two taps close together: the stress run's
    // double tap on Android, 2026-12-15). The earlier one ends here, as the tap it was, before the new one starts.
    const was = fingers.get(e.pointerId);
    if (was) up({ ...was.e, type: 'pointerup', clientX: was.x, clientY: was.y, stopImmediatePropagation() {}, stopPropagation() {} });
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now(), live: false, e });
    if (!gesture) gesture = { start: { x: e.clientX, y: e.clientY, t: now() }, most: 0, moved: false };
    gesture.most = Math.max(gesture.most, fingers.size);
    block(e);
    if (fingers.size > 1) { gesture.moved = true; for (const [, f] of fingers) if (!f.live) { f.live = true; forward('pointerdown', f.e, f, true); } }
  };
  const moveFinger = e => {
    if (mine.has(e)) return; const f = fingers.get(e.pointerId); if (!f) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { up({ ...lift(e), type: 'pointercancel' }); return; } // let go where nobody heard it, outside the window
    if (f.live) return; // a move: everything behind sees it
    if (Math.abs(e.clientX - f.x) < move.x && Math.abs(e.clientY - f.y) < move.y) { block(e); return; }
    f.live = true; gesture.moved = true; forward('pointerdown', e, e, true); // pressed here, now: the camera starts from this point
  };
  const up = e => {
    if (mine.has(e)) return; const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.live) { if (!fingers.size) finish(e, gesture?.most > 1 ? 'pinch' : 'drag'); return; }
    block(e);
    // A tap: lifted (not cancelled), never a move, alone, within TAP.ms (a long press, or a finger whose lift never
    // came and whose next press is long after, is none). Only a tap reaches behind, as a press and a lift in place.
    const long = now() - f.t > TAP.ms, tap = !fingers.size && !gesture?.moved && e.type === 'pointerup' && !long;
    if (tap) { forward('pointerdown', e, f); forward('pointerup', e, f); }
    if (fingers.size) return;
    finish(e, gesture?.most > 1 ? 'pinch' : tap ? 'tap' : gesture?.moved ? 'drag' : long && e.type === 'pointerup' ? 'long' : 'cancel');
    if (tap) { const [x, y] = toStage(f.x, f.y); onTap(x, y, e); }
  };
  // Let go over a button or the bar, not on the stage: the stage never heard it, the next press ended that old one and did nothing, and the picture turned
  // with no button down (issue 2431).
  const lift = e => ({ pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: e.clientX, clientY: e.clientY, stopImmediatePropagation() {}, stopPropagation() {} });
  const elsewhere = e => { const f = fingers.get(e.pointerId); if (!f || mine.has(e) || host.contains?.(e.target)) return; if (f.live) forward('pointerup', e); up({ ...lift(e), type: 'pointercancel' }); };
  const page = element.ownerDocument?.defaultView; page?.addEventListener('pointerup', elsewhere, true); page?.addEventListener('pointercancel', elsewhere, true);
  const opts = { capture: true };
  host.addEventListener('pointerdown', down, opts); host.addEventListener('pointermove', moveFinger, opts);
  host.addEventListener('pointerup', up, opts); host.addEventListener('pointercancel', up, opts);
  return { dispose() { page?.removeEventListener('pointerup', elsewhere, true); page?.removeEventListener('pointercancel', elsewhere, true); for (const [t, f] of [['pointerdown', down], ['pointermove', moveFinger], ['pointerup', up], ['pointercancel', up]]) host.removeEventListener(t, f, opts); } };
}
