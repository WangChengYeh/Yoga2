// Camera control centered on the coach (issue 241). With auto-framing on, OrbitControls keeps
// one finger: left/right turns around her, up/down raises or lowers the camera (still looking at
// her). This adds the zoom it switched off: two fingers apart = closer, together = farther;
// mouse wheel too. Double tap: back to the start (front, normal distance).
// A double tap is told by taps.js (issue 663): only finished taps count, not a drag's or a pinch's press.
// The zoom multiplies the 「3D 相機遠近」 setting for this visit only.
// min 0.5: up to twice as close as her whole body filling the screen. It was 1 (issue 341: 「3d 模型可以zoom in,
// 醜被放大」); the person, 2026-12-14, with the coach's model redone: 「都可以再zoom in 一點，之前是怕圖不漂亮」.
import { createTaps } from './taps.js?v=0.17.115';
import { createPersonAdjust } from '../stage-camera/adjust.js?v=0.17.115';
export const GESTURE_ZOOM = Object.freeze({ min: 0.5, max: 4 });
// person: where the person's zoom is kept (stageCamera.person, issue 710).
// onGesture(zoomBefore): a pinch or wheel is about to change the zoom (the person takes the camera, issue 305).
export function setupCameraGestures(element, { person = createPersonAdjust(), enabled = () => true, onReset = () => {}, onGesture = () => {}, now = () => performance.now() } = {}) {
  const taps = createTaps({ now });
  const pointers = new Map();
  const zoomBy = times => { onGesture(person.value.zoom); person.add({ zoom: times }, { zoomMin: GESTURE_ZOOM.min, zoomMax: GESTURE_ZOOM.max }); };
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  let pinch = null;
  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = spread();
    if (e.pointerType !== 'mouse') taps.down(e);
  };
  const move = e => {
    if (!pointers.has(e.pointerId)) return;
    taps.move(e);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch && enabled()) { const d = spread(); if (d > 10) { zoomBy(pinch / d); pinch = d; } }
  };
  const up = e => {
    pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null;
    if (e.type === 'pointerup' || !e.type) { if (taps.up(e) === 'double' && enabled()) { person.reset(); onReset(); } } else taps.cancel(e);
  };
  const wheel = e => { if (!enabled()) return; e.preventDefault?.(); zoomBy(Math.exp(e.deltaY * 0.0015)); };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(t, up);
  element.addEventListener('wheel', wheel, { passive: false });
  return {
    get zoom() { return person.value.zoom; },
    reset() { person.reset(); },
    dispose() {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) element.removeEventListener(t, up);
      element.removeEventListener('wheel', wheel);
    },
  };
}
