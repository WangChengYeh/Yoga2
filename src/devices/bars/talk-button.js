// The one button to talk with (devices/mic/tap.js), at the bottom in the middle, everywhere but in a yoga lesson. It stands over whatever card the
// bottom bar has open just now, and never on it; in the MV the song's words move up for it (style.css).
import { tr } from '../language/index.js?v=0.21.23';
import { onHold } from '../touch/index.js?v=0.21.23';
import { frontOf } from '../display/front.js?v=0.21.23';
import { el } from '../display/dom.js?v=0.21.23';

const LABEL = { off: '按一下說一句，按住可以一直交談', camera: '看得到你的嘴巴，直接說；也可以按一下說一句，按住一直交談', held: '一直聽著，放開結束', listening: '正在聽，請說', busy: '教練正在想，請等一下' }, SAYS = { camera: '直接說', listening: '請說', held: '一直聽著，放開結束' }, CARDS = ['show-choices', 'level-panel', 'stage-hint', 'show-caption'], LOOK_MS = 250;

export function setupTalkButton({ document, press, ready = () => false /* it may listen as the finger comes down */, onPress = () => {}, onHolding = () => {}, shown = () => true, now = () => performance.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = id => clearTimeout(id) }) {
  const button = el(document, 'talk-button'), root = document.documentElement; let was = null, looked = -Infinity;
  // Down: it listens at once where nothing has to be asked. A tap: one sentence. Held: a conversation, until the finger is off.
  const finger = button && onHold(button, {
    down() { if (!ready() || press.listening) return false; onPress(); return press.listening; },
    undone: () => !press.listening && !press.answering /* refused outside a tap, and asked for again in it */, tap: () => onPress(),
    long() { if (ready()) onHolding(); }, off(taken) { if (press.held) press.letGo(); else if (!taken && !ready()) onPress(); /* held before it was ever agreed to: now it is asked */ }, setTimer, clearTimer,
  });
  frontOf(document).on({ away() { finger?.lost(); press.drop?.(); } });
  const at = (left, bottom) => { button.style.left = left; button.style.bottom = bottom; };
  /** In the middle over the bottom bar. A card of choices is high and would push it up over her: beside the card where there is room (a phone on its side), else at the card's right end, clear of her. */
  function place() {
    const box = button.offsetParent?.getBoundingClientRect?.(), me = button.getBoundingClientRect?.(); if (!box || !me) return at('', '');
    const cards = CARDS.map(id => el(document, id)).filter(e => e && !e.hidden && e.getClientRects?.().length).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.top > box.top + box.height * .2), half = me.width / 2;
    const meets = (r, x) => r.left < x + half - 4 && r.right > x - half + 4, over = x => { const tops = cards.filter(r => meets(r, x)).map(r => r.top); return tops.length ? Math.round(box.bottom - Math.min(...tops)) : 0; };
    const middle = box.left + box.width / 2; let x = middle, high = over(x);
    if (high > box.height * .4) { const tall = cards.filter(r => box.bottom - r.top > box.height * .4), left = Math.min(...tall.map(r => r.left)), right = Math.max(...tall.map(r => r.right)); x = left - box.left > box.width * .35 ? left - half : right - half; high = over(x); }
    button.dataset.side = x > middle + 1 ? 'right' : ''; at(x === middle ? '' : `${Math.round(x - box.left)}px`, high ? `${high}px` : ''); // its own 10 px around it stand between
  }
  return {
    /** Each frame. */
    look() {
      if (!button) return;
      const state = shown() ? press.state : '';
      if (state !== was) {
        was = state; looked = -Infinity; button.hidden = !state; button.dataset.state = state || 'off'; if (state) { button.setAttribute('aria-label', LABEL[state]); const face = button.firstElementChild; if (face) face.dataset.say = tr(SAYS[state] || ''); } button.setAttribute('aria-pressed', String(state === 'listening' || state === 'held'));
        if (press.place) root.dataset.talk = 'press'; else delete root.dataset.talk; // which way of listening holds: the top bar's microphone is the lesson's
      }
      if (!state || now() - looked < LOOK_MS) return;
      looked = now(); if (root.dataset.mv) at('', ''); else place();
    },
  };
}
