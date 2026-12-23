// The second tap of a double tap belongs to what the first one was on. 跳過 pressed twice: the first press brought the lesson, whose 暫停
// came just under the finger, and the second stopped it; 離開瑜伽館 twice went out and back in, 我的造型 twice opened a file chooser.
// So a press soon after another, in the same place, is let go when what lies there now was not there when the taps began: another
// button, or the same one with other words on it. It is told from the finger (pointerdown); a click by itself (a keyboard's) is none.
export const DOUBLE = Object.freeze({ ms: 400, px: 40 });
const PRESSED = 'button,summary,a,label,input,select,textarea,[role="button"]';
const name = e => `${e.tagName} ${String(e.textContent || '').trim()}`; // the same button drawn anew is still that button
// The first tap on no button (the 3D picture, a panel's blank part) that brought one under the finger: the second is not for it (issue 1912).
const pressed = e => Boolean(e.matches?.(PRESSED));

/** On the whole page, before the buttons hear of it; in the event's own time (a busy page hears of a tap late). → its removal. */
export function dropSecondTaps(document, { ms = DOUBLE.ms, px = DOUBLE.px } = {}) {
  let first = null, dropped = false; // first: what the taps began on
  const seen = e => (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : e.getClientRects().length > 0);
  const under = (on, x, y) => { const r = on.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  const still = f => f.on.isConnected && seen(f.on) && under(f.on, f.x, f.y);
  const block = event => { event.stopPropagation(); if (event.cancelable) event.preventDefault(); };
  const down = event => {
    dropped = false; const on = event.target?.closest?.(PRESSED) || event.target, { clientX: x, clientY: y, timeStamp: t } = event;
    if (event.isPrimary === false || !on?.getBoundingClientRect || !under(on, x, y) /* no finger: made by a check */) { first = null; return; }
    if (first && t - first.t < ms && Math.hypot(x - first.x, y - first.y) < px && name(on) !== first.name && (on === first.on || !still(first) || (!first.pressed && pressed(on)))) { dropped = true; first.t = t; block(event); return; } // first stays what it was: a third tap is no other
    first = { on, name: name(on), x, y, t, pressed: pressed(on) };
  };
  // The rest of that press; what comes long after it (the keyboard's click) is its own.
  const after = event => { if (!dropped) return; if (event.timeStamp - first.t < 1000) block(event); if (event.type === 'click') dropped = false; };
  // Touch events too: what waits for a tap on touchend (the show's 點一下開始) hears of a dropped one otherwise (issue 1912).
  const types = [['pointerdown', down], ['touchstart', after], ['pointerup', after], ['touchend', after], ['click', after]];
  for (const [type, f] of types) document.addEventListener(type, f, true);
  return () => { for (const [type, f] of types) document.removeEventListener(type, f, true); };
}
