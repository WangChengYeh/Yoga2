// 觸控／表演時的手勢 (docs/MODULES.md, issue 584): one finger turns the show's shot, two zoom, a double tap puts it back
// (a double tap as taps.js tells it, issue 663).
// The numbers they change (turnDeg, upDeg, zoom) are applied to the shot by devices/stage-camera/adjust.js.
import { createTaps } from './taps.js?v=0.17.86';
import { SHOW_ADJUST } from '../stage-camera/adjust.js?v=0.17.86';
export function setupShowGestures(element, { enabled = () => true, onChange = () => {}, now = () => performance.now() } = {}) {
  let adjust = { turnDeg: 0, upDeg: 0, zoom: 1 }, pinch = null, drag = null; const taps = createTaps({ now });
  const pointers = new Map();
  const clampZoom = v => Math.min(SHOW_ADJUST.zoomMax, Math.max(SHOW_ADJUST.zoomMin, v));
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const changed = () => onChange({ ...adjust });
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
    if (pointers.size === 2 && pinch) { const d = spread(); if (d > 10) { adjust.zoom = clampZoom(adjust.zoom * pinch / d); pinch = d; changed(); } return; }
    if (pointers.size === 1 && drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
      adjust.turnDeg -= dx * SHOW_ADJUST.degPerPx;
      adjust.upDeg = Math.max(-60, Math.min(60, adjust.upDeg + dy * SHOW_ADJUST.degPerPx));
      if (dx || dy) changed();
    }
  };
  const up = e => {
    pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (!pointers.size) drag = null;
    if (e.type === 'pointerup' || !e.type) { if (taps.up(e) === 'double' && enabled()) { reset(); changed(); } } else taps.cancel(e);
  };
  const wheel = e => { if (!enabled()) return; e.preventDefault?.(); adjust.zoom = clampZoom(adjust.zoom * Math.exp(e.deltaY * 0.0015)); changed(); };
  function reset() { adjust = { turnDeg: 0, upDeg: 0, zoom: 1 }; }
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(t, up);
  element.addEventListener('wheel', wheel, { passive: false });
  return {
    get adjust() { return { ...adjust }; },
    reset,
    dispose() {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.removeEventListener(t, up);
      element.removeEventListener('wheel', wheel);
    },
  };
}
