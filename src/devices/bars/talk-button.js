// The one button to talk with (devices/mic/tap.js), at the bottom in the middle, everywhere but in a yoga lesson. It stands over whatever card the
// bottom bar has open just now, and never on it; in the MV the song's words move up for it (style.css).
import { tr } from '../language/index.js?v=0.21.20';
import { el } from '../display/dom.js?v=0.21.20';

const LABEL = { off: '按一下說話', camera: '看得到你的嘴巴，直接說；也可以按一下說話', listening: '正在聽，請說', busy: '教練正在想，請等一下' }, SAYS = { camera: '直接說', listening: '請說' }, CARDS = ['show-choices', 'level-panel', 'stage-hint', 'show-caption'], LOOK_MS = 250;

export function setupTalkButton({ document, press, onPress = () => {}, shown = () => true, now = () => performance.now() }) {
  const button = el(document, 'talk-button'), root = document.documentElement; let was = null, looked = -Infinity;
  button?.addEventListener('click', () => onPress());
  /** As high as the cards under it want it, in px from the stage's lower edge; 0: nothing there. */
  function over() {
    const box = button.offsetParent?.getBoundingClientRect?.(), me = button.getBoundingClientRect?.(); if (!box || !me) return 0;
    const tops = CARDS.map(id => el(document, id)).filter(e => e && !e.hidden && e.getClientRects?.().length).map(e => e.getBoundingClientRect())
      .filter(r => r.width > 0 && r.left < me.right + 6 && r.right > me.left - 6 && r.top > box.top + box.height * .25);
    return tops.length ? Math.round(box.bottom - Math.min(...tops.map(r => r.top))) : 0;
  }
  return {
    /** Each frame. */
    look() {
      if (!button) return;
      const state = shown() ? press.state : '';
      if (state !== was) {
        was = state; looked = -Infinity; button.hidden = !state; button.dataset.state = state || 'off'; if (state) { button.setAttribute('aria-label', LABEL[state]); const face = button.firstElementChild; if (face) face.dataset.say = tr(SAYS[state] || ''); } button.setAttribute('aria-pressed', String(state === 'listening'));
        if (press.place) root.dataset.talk = 'press'; else delete root.dataset.talk; // which way of listening holds: the top bar's microphone is the lesson's
      }
      if (!state || now() - looked < LOOK_MS) return;
      looked = now(); const high = root.dataset.mv ? 0 : over(); button.style.bottom = high ? `${high}px` : ''; // its own 10 px around it stand between
    },
  };
}
