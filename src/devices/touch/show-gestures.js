// 觸控／表演時的手勢 (docs/MODULES.md, issue 584): one finger turns the show's shot, two zoom, a double tap puts it back
// (a double tap as taps.js tells it, issue 663).
// The numbers they change (turnDeg, upDeg, zoom) are kept and applied by devices/stage-camera/adjust.js (person).
import { createTaps } from './taps.js?v=0.17.108';
import { SHOW_ADJUST, createPersonAdjust } from '../stage-camera/adjust.js?v=0.17.108';
export function setupShowGestures(element, { person = createPersonAdjust(), enabled = () => true, onChange = () => {}, now = () => performance.now() } = {}) {
  let pinch = null, drag = null; const taps = createTaps({ now });
  const pointers = new Map();
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const changed = () => onChange(person.value);
  const zoomBy = zoom => { person.add({ zoom }, SHOW_ADJUST); changed(); };
  const down = e => {
    if (!enabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { pinch = spread(); drag = null; }
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY };
    taps.down(e);
  };
  const move = e => {
    if (!pointers.has(e.pointerId) || !enabled()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); taps.move(e);
    if (pointers.size === 2 && pinch) { const d = spread(); if (d > 10) { zoomBy(pinch / d); pinch = d; } return; }
    if (pointers.size === 1 && drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
      if (dx || dy) { person.add({ turnDeg: -dx * SHOW_ADJUST.degPerPx, upDeg: dy * SHOW_ADJUST.degPerPx }); changed(); }
    }
  };
  const up = e => {
    pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (!pointers.size) drag = null;
    if (e.type === 'pointerup' || !e.type) { if (taps.up(e) === 'double' && enabled()) { person.reset(); changed(); } } else taps.cancel(e);
  };
  const wheel = e => { if (!enabled()) return; e.preventDefault?.(); zoomBy(Math.exp(e.deltaY * 0.0015)); };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(t, up);
  element.addEventListener('wheel', wheel, { passive: false });
  return {
    get adjust() { return person.value; },
    reset() { person.reset(); },
    dispose() {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.removeEventListener(t, up);
      element.removeEventListener('wheel', wheel);
    },
  };
}
