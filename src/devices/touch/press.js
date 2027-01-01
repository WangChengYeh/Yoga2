// A button that a finger works: a long press is a press like any other (a phone may send no click after it), and so is one that slides off it a little. Keys and screen readers send
// a click with no finger before it.
const SAME_MS = 700;
export function onPress(element, act, { now = () => performance.now() } = {}) {
  let finger = null, done = -Infinity;
  element?.addEventListener('pointerdown', e => { if (finger !== null || e.button > 0) return; finger = e.pointerId; try { element.setPointerCapture?.(e.pointerId); } catch { /* gone already */ } });
  element?.addEventListener('pointerup', e => { if (e.pointerId !== finger) return; finger = null; done = now(); act(); });
  for (const type of ['pointercancel', 'lostpointercapture']) element?.addEventListener(type, e => { if (e.pointerId === finger) finger = null; });
  element?.addEventListener('contextmenu', e => e.preventDefault());
  element?.addEventListener('click', () => { if (now() - done > SAME_MS) act(); else done = -Infinity; });
}
