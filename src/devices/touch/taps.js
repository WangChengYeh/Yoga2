// 觸控／點和雙擊 (issue 663): the one place that says what a tap is, for everything that counts taps. A tap is
// one finger, alone the whole time, put down and lifted within TAP.px and TAP.ms; a drag, a pinch, a cancel or a
// finger that slid off is not one. A double tap is two taps, the second put down within TAP.gap of the first one's
// lift. Before, the lesson and show gestures counted every press (a drag's start, a pinch's first finger, the
// press the stage owner forwards when a finger becomes a drag), so a quick touch after a drag reset the camera.
/** A tap: down and up within this many pixels and milliseconds; a double tap: the second down within gap of the first up. */
export const TAP = Object.freeze({ px: 12, ms: 500, gap: 300 });

/** Feed it the pointer events; up() answers 'double', 'tap' or null. */
export function createTaps({ now = () => performance.now(), tap = TAP } = {}) {
  const downs = new Map(); let crowd = false, lastUp = -Infinity;
  return {
    down(e) {
      const t = now();
      // A finger whose lift never came (the page lost the pointer) does not hold the next ones forever.
      for (const [id, d] of downs) if (t - d.t > tap.ms * 4) downs.delete(id);
      if (!downs.size) crowd = false;
      // The stage owner's press for a move or a pinch (index.js createStageGestures): never half a tap.
      downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t, moved: Boolean(e.yoga2NotTap) });
      if (downs.size > 1) crowd = true;
    },
    move(e) { const d = downs.get(e.pointerId); if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > tap.px) d.moved = true; },
    up(e) {
      const d = downs.get(e.pointerId), t = now(); downs.delete(e.pointerId);
      const x = e.clientX ?? d?.x, y = e.clientY ?? d?.y;
      if (!d || crowd || d.moved || t - d.t > tap.ms || Math.hypot(x - d.x, y - d.y) > tap.px) { if (!downs.size) crowd = false; return null; }
      if (d.t - lastUp < tap.gap) { lastUp = -Infinity; return 'double'; }
      lastUp = t; return 'tap';
    },
    /** pointercancel / pointerleave: that finger is no tap. */
    cancel(e) { downs.delete(e.pointerId); if (!downs.size) crowd = false; },
  };
}
