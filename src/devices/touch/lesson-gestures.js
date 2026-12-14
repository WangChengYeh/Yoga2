// Camera control centered on the coach (issue 241). With auto-framing on, OrbitControls keeps
// one finger: left/right turns around her, up/down raises or lowers the camera (still looking at
// her). This adds the zoom it switched off: two fingers apart = closer, together = farther;
// mouse wheel too. Double tap: back to the start (front, normal distance).
// The zoom multiplies the 「3D 相機遠近」 setting for this visit only.
// min 0.5: up to twice as close as her whole body filling the screen. It was 1 (issue 341: 「3d 模型可以zoom in,
// 醜被放大」); the person, 2026-12-14, with the coach's model redone: 「都可以再zoom in 一點，之前是怕圖不漂亮」.
export const GESTURE_ZOOM = Object.freeze({ min: 0.5, max: 4 });
// onGesture(zoomBefore): a pinch or wheel is about to change the zoom (the person takes the camera, issue 305).
export function setupCameraGestures(element, { enabled = () => true, onReset = () => {}, onGesture = () => {}, now = () => performance.now() } = {}) {
  let zoom = 1, lastTap = -Infinity;
  const pointers = new Map();
  const clamp = v => Math.min(GESTURE_ZOOM.max, Math.max(GESTURE_ZOOM.min, v));
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  let pinch = null;
  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = spread();
    if (pointers.size === 1 && e.pointerType !== 'mouse') {
      const t = now();
      if (t - lastTap < 300 && enabled()) { zoom = 1; onReset(); lastTap = -Infinity; } else lastTap = t;
    }
  };
  const move = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch && enabled()) { const d = spread(); if (d > 10) { onGesture(zoom); zoom = clamp(zoom * pinch / d); pinch = d; } }
  };
  const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
  const wheel = e => { if (!enabled()) return; e.preventDefault?.(); onGesture(zoom); zoom = clamp(zoom * Math.exp(e.deltaY * 0.0015)); };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(t, up);
  element.addEventListener('wheel', wheel, { passive: false });
  return {
    get zoom() { return zoom; },
    reset() { zoom = 1; },
    dispose() {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.removeEventListener(t, up);
      element.removeEventListener('wheel', wheel);
    },
  };
}
