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
  // A soundtrack the phone refused (no tap yet since the page loaded: the person, 2026-12-12:
  // 「夜市格鬥沒有聲音」, and nothing showed it): it starts on the next tap anywhere, at the show's
  // own time (at()), or from the 開啟聲音 button (play-levels.js).
  let blocked = null, plays = 0;
  const make = () => {
    if (!player && typeof w?.Audio === 'function') { player = new w.Audio(); player.preload = 'auto'; player.setAttribute?.('playsinline', ''); }
    return player;
  };
  function unlock({ silent = true } = {}) {
    // Not activated yet (navigator.userActivation, where the browser has it): wait for the next event.
    const activation = w?.navigator?.userActivation;
    if (activation && !activation.isActive) return;
    if (!speech && w?.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function') {
      try { const u = new w.SpeechSynthesisUtterance(' '); w.speechSynthesis.speak(u); speech = true; } catch {}
    }
    const a = make();
    if (silent && !music && a && !blocked) { // a refused soundtrack takes the tap itself (resume)
      a.src = SILENT_WAV;
      try {
        const p = a.play();
        const ok = () => { music = true; if (a.src === SILENT_WAV) a.pause(); done(); };
        if (p?.then) p.then(ok, () => {}); else ok();
      } catch {}
    }
    done();
  }
  let listening = false, told = false;
  function done() {
    if (!speech || (!music && player) || blocked) return;
    if (listening) { for (const e of EVENTS) doc?.removeEventListener(e, onGesture, true); listening = false; }
    if (!told) { told = true; onRuntime('sound', { phase: 'unlocked' }); }
  }
  // Each tap, key or click until the sound is free: unlock, and start a soundtrack that was refused.
  function onGesture() { if (blocked) { resume(); unlock({ silent: false }); } else unlock(); }
  function listen() { if (listening || !doc) return; listening = true; for (const e of EVENTS) doc.addEventListener(e, onGesture, true); }
  listen();
  function resume() {
    const b = blocked; if (!b) return false;
    blocked = null;
    try { b.a.currentTime = Math.max(0, b.at()); } catch {}
    const p = b.a.play();
    const ok = () => { music = true; onRuntime('sound', { phase: 'resumed' }); done(); };
    if (p?.then) p.then(ok, error => { blocked = b; listen(); onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' }); }); else ok();
    return true;
  }
  let muted = false;
  return {
    unlock,
    // The sound wish (media-wish.js): the shows' music player muted or not.
    setMuted(on) { muted = Boolean(on); const a = make(); if (a) a.muted = muted; },
    get muted() { return muted; },
    get unlocked() { return speech && (music || !player); },
    // The soundtrack is waiting for a tap.
    get blocked() { return Boolean(blocked); },
    resume,
    // The shows' soundtrack plays on this one element (play-levels.js); at(): where the show is now, s.
    play(src, { at = () => 0 } = {}) {
      const a = make(); if (!a) return null;
      blocked = null; const mine = ++plays;
      a.src = src; a.currentTime = 0; a.muted = muted;
      a.play()?.catch?.(error => {
        onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' });
        if (mine === plays) { blocked = { a, at }; listen(); } // not a later show's
      });
      return a;
    },
    // The show ended: nothing waits for a tap any more.
    stop() { blocked = null; plays++; },
  };
}
