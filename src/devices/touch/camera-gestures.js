// 觸控／轉動和縮放畫面 (docs/MODULES.md, issue 907): the one way the fingers move the stage camera, in every place (the town, a
// lesson, a show): one finger goes round her and up and down, two fingers (or the wheel) nearer and farther, a double tap
// (taps.js, issue 663) puts it back. They change the person's value and nothing else (devices/stage-camera/adjust.js);
// where that takes the camera is round-eyes.js's.
import { createTaps } from './taps.js?v=0.18.119';
import { createPersonAdjust } from '../stage-camera/adjust.js?v=0.18.119';

/**
 * How strongly a finger moves the camera (the person, 2026-12-15: 「觸控不要那麼靈敏！慢慢移！」): degrees per pixel of drag, and
 * how much of the fingers' spread is zoomed (1: twice as far apart is twice as near; .5: four times as far apart).
 */
export const TOUCH_FEEL = Object.freeze({ degPerPx: 0.2, pinch: 0.5, wheel: 0.0015 });

/** enabled(): may the person move it now. onChange(value): they did. onReset(): a double tap. */
export function setupCameraGestures(element, { person = createPersonAdjust(), enabled = () => true, onChange = () => {}, onReset = () => {}, now = () => performance.now() } = {}) {
  const taps = createTaps({ now }), pointers = new Map(); let pinch = null;
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const change = by => { person.add(by); onChange(person.value); };
  const start = () => { pinch = pointers.size === 2 ? spread() : null; person.touching = pointers.size > 0; };
  const down = e => {
    if (!enabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); start(); taps.down(e);
  };
  const move = e => {
    const was = pointers.get(e.pointerId); if (!was || !enabled()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); taps.move(e);
    if (pointers.size === 2 && pinch) { const d = spread(); if (d > 10) { change({ zoom: (pinch / d) ** TOUCH_FEEL.pinch }); pinch = d; } return; }
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    if (pointers.size === 1 && (dx || dy)) change({ turnDeg: -dx * TOUCH_FEEL.degPerPx, upDeg: dy * TOUCH_FEEL.degPerPx });
  };
  const up = e => {
    if (!pointers.delete(e.pointerId)) return; start();
    if (e.type === 'pointerup' || !e.type) { if (taps.up(e) === 'double' && enabled()) { person.reset(); onReset(); } } else taps.cancel(e);
  };
  const wheel = e => { if (!enabled()) return; e.preventDefault?.(); change({ zoom: Math.exp(e.deltaY * TOUCH_FEEL.wheel) }); };
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerleave', up], ['wheel', wheel]];
  for (const [type, handler] of on) element.addEventListener(type, handler, type === 'wheel' ? { passive: false } : undefined);
  return {
    get zoom() { return person.value.zoom; },
    dispose() { person.touching = false; for (const [type, handler] of on) element.removeEventListener(type, handler); },
  };
}
