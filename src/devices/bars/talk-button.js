// The one button to talk with (devices/mic/tap.js), at the bottom in the middle, everywhere but in a yoga lesson. It stands over whatever card the
// bottom bar has open just now, and never on it; in the MV the song's words move up for it (style.css).
import { tr } from '../language/index.js?v=0.21.42';
import { onPress } from '../touch/index.js?v=0.21.42';
import { frontOf } from '../display/front.js?v=0.21.42';
import { el } from '../display/dom.js?v=0.21.42';

const LABEL = { off: '點一下，開始說話', camera: '看得到你的嘴巴，直接說；也可以點一下，開始說話', hears: '正在聽，請說', on: '一直聽著，再點一下結束', busy: '教練正在想，請等一下' }, SAYS = { camera: '直接說', hears: '請說', on: '一直聽著\n再點一下結束' /* broken here, and nowhere else */ }, CARDS = ['show-choices', 'level-panel', 'level-status' /* 「過關！」: on an upright phone a line of its own, over the panel it is in */, 'stage-hint', 'show-caption'], LOOK_MS = 250, HIGH = .25 /* of the screen: a card higher than this is one of choices. The party's is .31 on a long phone (Pixel 7), a bar with its line .16 */;

export function setupTalkButton({ document, press, onPress: act = () => {}, shown = () => true, now = () => performance.now() }) {
  const button = el(document, 'talk-button'), root = document.documentElement; let was = null, looked = -Infinity;
  if (button) onPress(button, () => act());
  frontOf(document).on({ away() { press.drop?.(); } });
  const at = (left, bottom) => { button.style.left = left; button.style.bottom = bottom; };
  /** In the middle over the bottom bar. A card of choices is high and would push it up over her: beside the card where there is room (a phone on its side), else at the card's right end, clear of her. */
  function place() {
    const box = button.offsetParent?.getBoundingClientRect?.(), me = button.getBoundingClientRect?.(); if (!box || !me) return at('', '');
    const town = root.dataset.levelPhase === 'map'; // the level panel is there for screen readers only, not seen (style.css clips it): counted as a card, it pushed the button onto 第 4 關's sign
    const cards = CARDS.filter(id => !town || !id.startsWith('level-')).map(id => el(document, id)).filter(e => e && !e.hidden && e.getClientRects?.().length).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.top > box.top + box.height * .1 /* on its side a long card begins 72 px down: .2 of a 360 px screen */), half = me.width / 2;
    const meets = (r, x) => r.left < x + half - 4 && r.right > x - half + 4, over = x => { const tops = cards.filter(r => meets(r, x)).map(r => r.top); return tops.length ? Math.round(box.bottom - Math.min(...tops)) : 0; };
    const middle = box.left + box.width / 2; if (town) { const x = (me.left + me.right) / 2, high = over(x); button.dataset.side = x > middle + 1 ? 'right' : ''; return at('', high ? `${high}px` : ''); } // style.css says where
    let x = middle, high = over(x);
    if (high > box.height * HIGH) { const tall = cards.filter(r => box.bottom - r.top > box.height * HIGH), left = Math.min(...tall.map(r => r.left)), right = Math.max(...tall.map(r => r.right)); x = left - box.left > box.width * .35 ? left - half : right - half; high = over(x); }
    button.dataset.side = x > middle + 1 ? 'right' : ''; at(x === middle ? '' : `${Math.round(x - box.left)}px`, high ? `${high}px` : ''); // its own 10 px around it stand between
  }
  return {
    /** Each frame. */
    look() {
      if (!button) return;
      const state = shown() ? press.state : '';
      if (state !== was) {
        was = state; looked = -Infinity; button.hidden = !state; button.dataset.state = state || 'off'; if (state) { button.setAttribute('aria-label', LABEL[state]); const face = button.firstElementChild; if (face) face.dataset.say = tr(SAYS[state] || ''); } button.setAttribute('aria-pressed', String(state === 'on'));
        if (press.place) root.dataset.talk = 'press'; else delete root.dataset.talk; // which way of listening holds: the top bar's microphone is the lesson's
      }
      if (!state || now() - looked < LOOK_MS) return;
      looked = now(); if (root.dataset.mv) at('', ''); else place();
    },
  };
}
