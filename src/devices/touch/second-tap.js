// The second tap of a double tap belongs to what the first one was on. 跳過 pressed twice: the first press brought the lesson, whose 暫停
// came just under the finger, and the second stopped it; 離開瑜伽館 twice went out and back in, 我的造型 twice opened a file chooser.
// So a press soon after another, in the same place, is let go when what lies there now was not there when the taps began: a button that
// came, or moved, under the finger, whatever the first tap was on (a button, the 3D, an empty part of a panel), or the same one with
// other words on it. It is told from the finger (pointerdown); a click by itself (a keyboard's) is none.
import { all } from '../display/dom.js?v=0.20.121';

export const DOUBLE = Object.freeze({ ms: 400, px: 40 });
const NEAR = 20;
const PRESSED = 'button,summary,a,label,input,select,textarea,[role="button"]';
const name = e => `${e.tagName} ${String(e.textContent || '').trim()}`; // the same button drawn anew is still that button
// The first tap on no button (the 3D picture, a panel's blank part) that brought one under the finger: the second is not for it (issue 1912).
const pressed = e => Boolean(e.matches?.(PRESSED));

/** On the whole page, before the buttons hear of it; in the event's own time (a busy page hears of a tap late). → its removal. */
export function dropSecondTaps(document, { ms = DOUBLE.ms, px = DOUBLE.px } = {}) {
  let first = null, dropped = false; // first: what the taps began on
  const seen = e => (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : e.getClientRects().length > 0);
  const under = (r, x, y, more = 0) => x >= r.left - more && x <= r.right + more && y >= r.top - more && y <= r.bottom + more;
  const still = f => f.on.isConnected && seen(f.on) && under(f.on.getBoundingClientRect(), f.x, f.y);
  // The buttons a second tap could reach, as they are when the taps begin: seen, and nothing over them on the finger's side (a little inside: their corners are round).
  const inside = (v, a, b, by) => Math.max(a + by, Math.min(b - by, v));
  const open = (e, r, x, y) => { const by = Math.min(r.right - r.left, r.bottom - r.top) * .35, top = document.elementFromPoint(inside(x, r.left, r.right, by), inside(y, r.top, r.bottom, by)); return Boolean(top) && (e === top || e.contains(top)); };
  const buttons = (x, y) => all(document, PRESSED).map(e => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => r.right > r.left && under(r, x, y, px) && seen(e) && open(e, r, x, y)).map(({ e, r }) => ({ name: name(e), r }));
  // A button: it, or the same one drawn anew, lay there with these words. Anything else: what the taps began on is still there.
  const wasThere = (on, x, y) => (on.closest?.(PRESSED) ? (on === first.on && name(on) === first.name) || first.near.some(b => b.name === name(on) && under(b.r, x, y, 2)) : on === first.on || name(on) === first.name || still(first));
  const block = event => { event.stopPropagation(); if (event.cancelable && event.type !== 'touchend') event.preventDefault(); }; // a touchend prevented takes its click with it, and that is where this press ends
  const down = event => {
    dropped = false; const on = event.target?.closest?.(PRESSED) || event.target, { clientX: x, clientY: y, timeStamp: t } = event;
    if (event.isPrimary === false || !on?.getBoundingClientRect || !under(on.getBoundingClientRect(), x, y, NEAR) /* no finger: made by a check. In the gap between two buttons the browser gives a finger to the nearest one */) { first = null; return; }
    if (first && t - first.t < ms && Math.hypot(x - first.x, y - first.y) < px && !wasThere(on, x, y)) { dropped = true; first.t = t; block(event); return; } // first stays what it was: a third tap is no other
    first = { on, name: name(on), near: buttons(x, y), x, y, t };
  };
  // The rest of that press; what comes long after it (the keyboard's click) is its own. The touchend too: a show's 「點一下開始」 hears it.
  const after = event => { if (!dropped) return; if (event.timeStamp - first.t < 1000) block(event); if (event.type === 'click') dropped = false; };
  const types = [['pointerdown', down], ['pointerup', after], ['touchend', after], ['click', after]];
  for (const [type, f] of types) document.addEventListener(type, f, true);
  return () => { for (const [type, f] of types) document.removeEventListener(type, f, true); };
}
