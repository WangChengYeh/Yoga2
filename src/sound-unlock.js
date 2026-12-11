// iPhone (WebKit) plays sound only once a tap has started it (the person, 2026-12-12: 「使用iPhone 跑一次，
// 我都沒有聲音」; measured on iPhone 13, iOS 27.2: speechSynthesis.speak() outside a tap gives no start,
// end or error, and Audio.play() rejects with NotAllowedError). On the first tap, key or click anywhere:
// one empty utterance (after it, the coach's voice speaks at any time) and one silent play of the one
// music player the shows reuse (an element once played in a tap may play later with a new src).
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
// Only the events that give the page a user activation on iPhone: touchend, click, keydown. pointerdown
// comes at the start of a touch, before the activation: unlocking there did nothing and used up the try.
const EVENTS = ['touchend', 'click', 'keydown'];

export function setupSoundUnlock({ window: w = globalThis.window, onRuntime = () => {} } = {}) {
  const doc = w?.document;
  let player = null, speech = false, music = false;
  const make = () => {
    if (!player && typeof w?.Audio === 'function') { player = new w.Audio(); player.preload = 'auto'; player.setAttribute?.('playsinline', ''); }
    return player;
  };
  function unlock() {
    // Not activated yet (navigator.userActivation, where the browser has it): wait for the next event.
    const activation = w?.navigator?.userActivation;
    if (activation && !activation.isActive) return;
    if (!speech && w?.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function') {
      try { const u = new w.SpeechSynthesisUtterance(' '); w.speechSynthesis.speak(u); speech = true; } catch {}
    }
    const a = make();
    if (!music && a) {
      a.src = SILENT_WAV;
      try {
        const p = a.play();
        const ok = () => { music = true; if (a.src === SILENT_WAV) a.pause(); done(); };
        if (p?.then) p.then(ok, () => {}); else ok();
      } catch {}
    }
    done();
  }
  function done() {
    if (!speech || (!music && player)) return;
    for (const e of EVENTS) doc?.removeEventListener(e, unlock, true);
    onRuntime('sound', { phase: 'unlocked' });
  }
  for (const e of EVENTS) doc?.addEventListener(e, unlock, true);
  return {
    unlock,
    get unlocked() { return speech && (music || !player); },
    // The shows' soundtrack plays on this one element (play-levels.js).
    play(src) {
      const a = make(); if (!a) return null;
      a.src = src; a.currentTime = 0;
      a.play()?.catch?.(error => onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' }));
      return a;
    },
  };
}
