import { frontOf } from '../display/front.js?v=0.21.29';
import { soundActions, mediaWishStore, SOUND_KEY } from '../platform/media-wish.js?v=0.21.29';
import { onDocument } from '../touch/index.js?v=0.21.29';
// The sound output wish (issue 219, media-wish.js soundActions): the 「聲音」 button in the top bar,
// saved. Checked now, on each return to the front, each tap (iPhone resumes sound only in one) and
// every few seconds. Each tap also wakes the cheer music's clock (iPhone runs it only from inside one;
// issue 655: play-mode.js listened for that itself). outputs: { silence(on), cheerState(), cheerResume(), cheerPrime(),
// look(front): is the clock that says it runs really going on (music.js) }.
export function setupSoundWish({ document, button, outputs, store = mediaWishStore(undefined, SOUND_KEY), everyMs = 3000, setInterval = globalThis.setInterval, onRuntime = () => {}, onChange = () => {}, onPress = () => {}, isOn = () => store.value /* what the button shows: the AI may have it otherwise than the wish */, lacks = () => null /* 'coach' or 'music': only the other one is heard */ }) {
  let applied = null, last = null, checks = 0;
  function check() {
    checks++;
    if (store.value) outputs.look?.(!document.hidden);
    const cheer = outputs.cheerState?.() || 'none';
    for (const action of soundActions({ wish: store.value, visible: !document.hidden, applied, cheer })) {
      try {
        if (action === 'silence') { outputs.silence(true); applied = false; }
        else if (action === 'unmute') { outputs.silence(false); applied = true; }
        else if (action === 'cheer-resume') outputs.cheerResume?.();
        last = { action, at: Date.now(), cheer };
        onRuntime('sound-wish', { phase: action });
      } catch (error) { last = { action, error: String(error?.message || error) }; }
    }
    show();
  }
  function show() {
    if (!button) return;
    button.textContent = { music: '聲音：音樂關著', coach: '聲音：教練關著' }[lacks()] || (isOn() ? '聲音：開' : '聲音：關');
    // aria-pressed and the look are flow/default-media.js's alone (#1712: written here too, the last writer won); it draws again now.
    try { onChange(store.value); } catch { /* the drawing is not this module's */ }
  }
  button?.addEventListener('click', () => { const on = lacks() ? store.value : !isOn(); /* one of the two as the AI has it: a press gives both back as the person had them */ onPress(); store.set(on); applied = null; check(); });
  frontOf(document).on({ away: check, back: check });
  if (document.addEventListener) for (const e of ['touchend', 'click', 'keydown']) onDocument(document, e, () => { outputs.cheerPrime?.(); if (store.value) check(); }, true);
  setInterval?.(check, everyMs);
  check();
  return {
    get value() { return store.value; },
    set(on) { store.set(on); check(); return store.value; },
    check,
    get diagnostics() { return { wish: store.value ? 'on' : 'off', applied, cheer: outputs.cheerState?.() || 'none', checks, last }; },
  };
}
