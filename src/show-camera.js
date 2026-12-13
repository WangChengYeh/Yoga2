// The person's camera adjustment during a show (issue 332: 「表演也要可以改變相機角度」; issue 305: 「把程式的
// 調整加上人的調整，手指上滑是調多少，zoom in 多少，人的調整換場景時就歸零」). The show keeps directing
// its own shots; one finger left/right turns around the point it looks at, up/down raises or lowers
// the camera, two fingers (or the wheel) take it farther. The adjustment is added on every shot of the
// show and goes back to zero for the next show; a double tap clears it.
export const SHOW_ADJUST = Object.freeze({ zoomMin: 0.5 /* up to twice as close; it was 1 (issue 341) until 2026-12-14: 「都可以再zoom in 一點」 */, zoomMax: 4, degPerPx: 0.4, upMinDeg: -5, upMaxDeg: 85 });
const RAD = Math.PI / 180;

// The show's shot (pos, target) turned and pulled back by the adjustment.
export function adjustShot(pos, target, { turnDeg = 0, upDeg = 0, zoom = 1 } = {}) {
  const o = pos.map((v, i) => v - target[i]), r = Math.hypot(...o) || 1e-6;
  const az = Math.atan2(o[0], o[2]) + turnDeg * RAD;
  const el = Math.max(SHOW_ADJUST.upMinDeg * RAD, Math.min(SHOW_ADJUST.upMaxDeg * RAD, Math.asin(Math.max(-1, Math.min(1, o[1] / r))) + upDeg * RAD));
  const d = r * zoom;
  return [target[0] + d * Math.cos(el) * Math.sin(az), target[1] + d * Math.sin(el), target[2] + d * Math.cos(el) * Math.cos(az)];
}

export function setupShowGestures(element, { enabled = () => true, onChange = () => {}, now = () => performance.now() } = {}) {
  let adjust = { turnDeg: 0, upDeg: 0, zoom: 1 }, lastTap = -Infinity, pinch = null, drag = null;
  const pointers = new Map();
  const clampZoom = v => Math.min(SHOW_ADJUST.zoomMax, Math.max(SHOW_ADJUST.zoomMin, v));
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const changed = () => onChange({ ...adjust });
  const down = e => {
    if (!enabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { pinch = spread(); drag = null; }
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY };
      const t = now();
      if (t - lastTap < 300) { reset(); changed(); lastTap = -Infinity; } else lastTap = t;
    }
  };
  const move = e => {
    if (!pointers.has(e.pointerId) || !enabled()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) { const d = spread(); if (d > 10) { adjust.zoom = clampZoom(adjust.zoom * pinch / d); pinch = d; changed(); } return; }
    if (pointers.size === 1 && drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
      adjust.turnDeg -= dx * SHOW_ADJUST.degPerPx;
      adjust.upDeg = Math.max(-60, Math.min(60, adjust.upDeg + dy * SHOW_ADJUST.degPerPx));
      if (dx || dy) changed();
    }
  };
  const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (!pointers.size) drag = null; };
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
