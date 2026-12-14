import { soundActions, mediaWishStore, SOUND_KEY } from '../../media-wish.js?v=0.17.63';
// The sound output wish (issue 219, media-wish.js soundActions): the 「聲音」 button in the top bar,
// saved. Checked now, on each return to the front, each tap (iPhone resumes sound only in one) and
// every few seconds. outputs: { silence(on), cheerState(), cheerResume() }.
export function setupSoundWish({ document, button, outputs, store = mediaWishStore(undefined, SOUND_KEY), everyMs = 3000, setInterval = globalThis.setInterval, onRuntime = () => {} }) {
  let applied = null, last = null, checks = 0;
  function check() {
    checks++;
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
    button.textContent = store.value ? '聲音：開' : '聲音：關';
    button.setAttribute('aria-pressed', String(store.value));
  }
  button?.addEventListener('click', () => { store.set(!store.value); check(); });
  document.addEventListener?.('visibilitychange', check);
  for (const e of ['touchend', 'click', 'keydown']) document.addEventListener?.(e, () => { if (store.value) check(); }, true);
  setInterval?.(check, everyMs);
  check();
  return {
    get value() { return store.value; },
    set(on) { store.set(on); check(); return store.value; },
    check,
    get diagnostics() { return { wish: store.value ? 'on' : 'off', applied, cheer: outputs.cheerState?.() || 'none', checks, last }; },
  };
}
