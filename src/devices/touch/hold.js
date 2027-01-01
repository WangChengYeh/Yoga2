// A button that can be tapped and held (the microphone: bars/talk-button.js). Down; up soon: a tap. Still down after HOLD_MS: held, until the finger is off. Sliding off the
// button changes nothing (the pointer is caught); a touch the phone takes away ends it like a finger lifted.
export const HOLD_MS = 350;

/** down() → true: it took the finger at once, and the tap that follows has nothing more to do unless undone(). long(), off(taken): held, and let go. tap(). → { lost() }: forget the finger. */
export function onHold(element, { down = () => false, undone = () => false, long = () => {}, off = () => {}, tap = () => {}, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  let finger = null, timer = null, begun = false, held = false, quiet = false;
  const stop = () => { finger = null; clearTimer(timer); timer = null; }, up = taken => { stop(); if (!held) return; held = false; quiet = !taken; off(taken); };
  element?.addEventListener('pointerdown', e => {
    if (finger !== null || e.button > 0) return;
    finger = e.pointerId; quiet = held = false; try { element.setPointerCapture?.(e.pointerId); } catch { /* gone already */ }
    begun = down() === true; timer = setTimer(() => { timer = null; held = true; long(); }, HOLD_MS);
  });
  for (const [type, taken] of [['pointerup', false], ['pointercancel', true], ['lostpointercapture', true]]) element?.addEventListener(type, e => { if (e.pointerId === finger) up(taken); });
  element?.addEventListener('contextmenu', e => e.preventDefault());
  element?.addEventListener('click', () => { const was = begun; begun = false; if (quiet) quiet = false; else if (!was || undone()) tap(); }); // a click with no finger: a key, a screen reader
  return { lost() { stop(); held = false; } };
}
