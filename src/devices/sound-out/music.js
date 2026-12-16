// iPhone (WebKit) plays sound only once a tap has started it (the person, 2026-12-12: 「使用iPhone 跑一次，
// 我都沒有聲音」; measured on iPhone 13, iOS 27.2: speechSynthesis.speak() outside a tap gives no start,
// end or error, and Audio.play() rejects with NotAllowedError). On the first tap, key or click anywhere:
// one empty utterance (after it, the coach's voice speaks at any time) and one silent play of the one
// music player the shows reuse (an element once played in a tap may play later with a new src).
import { net } from '../net/index.js?v=0.17.114';
import { onDocument } from '../touch/index.js?v=0.17.114';
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
// Only the events that give the page a user activation on iPhone: touchend, click, keydown. pointerdown
// comes at the start of a touch, before the activation: unlocking there did nothing and used up the try.
const EVENTS = ['touchend', 'click', 'keydown'];

export function setupSoundUnlock({ window: w = globalThis.window, onRuntime = () => {}, talking = () => false, load = src => net.small(src, { fetch: (...a) => w.fetch(...a) }) } = {}) {
  const doc = w?.document;
  let player = null, speech = false, music = false;
  // A soundtrack the phone refused (no tap yet since the page loaded: the person, 2026-12-12:
  // 「夜市格鬥沒有聲音」, and nothing showed it): it starts on the next tap anywhere, at the show's
  // own time (at()), or from the 開啟聲音 button (play-levels.js).
  let blocked = null, plays = 0, inUse = false; // inUse: the music element has a show's soundtrack
  // Web Audio (the person, 2026-12-13, on 夜市格鬥 with 聲音：開 and a 開啟聲音 button anyway: 「聲音都已經開啟，
  // 表演就直接有聲音」): an AudioContext started inside a tap keeps running, so a show's soundtrack plays
  // through it whenever the show starts, tap or not. The music element below is the fallback.
  let ctx = null, last = null, tapped = false; const gains = new Set();
  // Once on, the sound stays on (issue 337, the person: 「放完音樂為什麼要關閉？下次進來又要再點」): iPhone
  // pauses the AudioContext when the microphone or another sound takes over (state suspended or
  // interrupted). It is started again at once, and on any later tap; a soundtrack asked for meanwhile
  // waits and starts at the show's own time as soon as it runs again.
  let ran = false; const waiting = new Set();
  // But never while she speaks (issue 768, 「語音斷的」; iPhone, iOS 27): her voice takes the phone's sound (the context is
  // interrupted about 0.8 s into the sentence), and starting the context again took it back from her: the sentence stopped,
  // no end ever came, and every line after it waited and was dropped. The music comes back when she has finished.
  // Nor the moment before (issue 775): the tap on a choice woke the clock 40 ms before her line, which was cut the same way.
  // So it starts only after a quiet moment (QUIET); a tap's activation still holds then.
  // Issue 783 (「沒有聲音」): started 50–300 ms before a line, it left that line without a sound and without an end. So the
  // quiet is counted from her last word, not from when the phone stopped the music, and for SETTLE after it was
  // started a line waits (settles; speaker.js).
  const QUIET = 400, LOOK = 100, SETTLE = 800, clock = () => (w?.performance || globalThis.performance).now();
  let wakeLater = null, quietFrom = 0, woke = null;
  const following = new Set();   // soundtracks playing: after a stop they go on at the show's time
  const look = () => {
    wakeLater = setTimeout(() => {
      wakeLater = null; if (ctx.state === 'running' || ctx.state === 'closed') return;
      if (talking()) quietFrom = clock();
      if (clock() - quietFrom < QUIET) return look();
      woke = clock(); onRuntime('sound', { phase: 'resume', code: ctx.state }); try { ctx.resume?.()?.catch?.(() => {}); } catch {}
    }, LOOK);
    wakeLater.unref?.();
  };
  const revive = () => {
    if (!ctx || !ran || ctx.state === 'running' || ctx.state === 'closed') return;
    if (wakeLater) return;
    quietFrom = clock(); look();
  };
  const context = () => {
    const C = w?.AudioContext || w?.webkitAudioContext;
    if (!ctx && typeof C === 'function') {
      try { ctx = new C(); } catch { ctx = null; }
      if (ctx) {
        const changed = () => {
          if (ctx.state === 'running') { ran = true; for (const f of [...waiting]) f(); for (const f of following) f(); }
          else if (ran) { onRuntime('sound', { phase: 'context', code: ctx.state }); revive(); }
        };
        if (ctx.addEventListener) ctx.addEventListener('statechange', changed); else ctx.onstatechange = changed;
        if (ctx.state === 'running') ran = true;
      }
    }
    return ctx;
  };
  const make = () => {
    if (!player && typeof w?.Audio === 'function') { player = new w.Audio(); player.preload = 'auto'; player.setAttribute?.('playsinline', ''); }
    return player;
  };
  function unlock({ silent = true } = {}) {
    // Not activated yet (navigator.userActivation, where the browser has it): wait for the next event.
    const activation = w?.navigator?.userActivation;
    if (activation && !activation.isActive) return;
    if (ran && talking()) return; // a tap while she speaks must not cut her (issue 768); the next one will do
    if (!speech && w?.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function') {
      try { const u = new w.SpeechSynthesisUtterance(' '); w.speechSynthesis.speak(u); speech = true; } catch {}
    }
    const c = context();
    if (c) { try { c.resume?.()?.catch?.(() => {}); const b = c.createBuffer(1, 1, 22050), n = c.createBufferSource(); n.buffer = b; n.connect(c.destination); n.start(0); } catch {} }
    const a = make();
    if (silent && !music && a && !blocked && !inUse) { // a refused soundtrack takes the tap itself (resume); one that plays is left alone
      a.loop = false; a.src = SILENT_WAV; // never round and round: an empty sound that repeats keeps the page busy for good
      try {
        const p = a.play();
        const ok = () => { music = true; if (a.src === SILENT_WAV) a.pause(); done(); };
        if (p?.then) p.then(ok, () => {}); else ok();
      } catch {}
    }
    done();
  }
  let listening = false, told = false, gestureOff = [];
  function done() {
    if (!speech || (!music && player) || blocked) return;
    if (listening) { for (const off of gestureOff) off(); gestureOff = []; listening = false; }
    if (!told) { told = true; onRuntime('sound', { phase: 'unlocked' }); }
  }
  // Each tap, key or click until the sound is free: unlock, and start a soundtrack that was refused.
  function onGesture() { tapped = true; if (blocked) { resume(); unlock({ silent: false }); } else unlock(); }
  function listen() { if (listening || !doc) return; listening = true; gestureOff = EVENTS.map(e => onDocument(doc, e, onGesture, true)); }
  listen();
  if (w?.addEventListener) for (const e of EVENTS) onDocument(w, e, revive, true); // every later tap starts a paused sound again
  function resume() {
    if (waiting.size) { revive(); if (!blocked) return true; }
    const b = blocked; if (!b) return false;
    blocked = null;
    try { b.a.currentTime = Math.max(0, b.at()); } catch {}
    const p = b.a.play();
    const ok = () => { music = true; onRuntime('sound', { phase: 'resumed' }); done(); };
    if (p?.then) p.then(ok, error => { blocked = b; listen(); onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' }); }); else ok();
    return true;
  }
  let muted = false;
  const decoded = new Map();   // see decode() below
  return {
    unlock,
    // The sound wish (media-wish.js): the shows' music player muted or not.
    setMuted(on) { muted = Boolean(on); const a = make(); if (a) a.muted = muted; for (const g of gains) g.gain.value = muted ? 0 : 1; },
    get muted() { return muted; },
    get unlocked() { return speech && (music || !player); },
    // The soundtrack is waiting for a tap.
    get blocked() { return Boolean(blocked) || waiting.size > 0; },
    resume,
    // The shows' soundtrack plays on this one element (play-levels.js); at(): where the show is now, s.
    // loop: again from its start when it ends, for a show without a fixed length (show-kit/play.js).
    play(src, { at = () => 0, loop = false } = {}) {
      blocked = null; const mine = ++plays;
      if (ctx?.state === 'running') ran = true;
      if (ctx && (ctx.state === 'running' || ran) && ctx.state !== 'closed' && typeof w?.fetch === 'function') { revive(); return track(src, at, mine, loop); }
      return element(src, at, mine, loop);
    },
    // Fetch and decode a soundtrack ahead (null where Web Audio is not running: it then starts as before).
    prepare(src) { if (!ctx || ctx.state === 'closed' || typeof w?.fetch !== 'function') return Promise.resolve(null); return decode(src).catch(() => null); },
    // The show ended: nothing waits for a tap any more.
    stop() { blocked = null; inUse = false; plays++; waiting.clear(); },
    // The last soundtrack that played through Web Audio (tests, the debug bundle).
    get last() { return last; },
    // running: the shows' music plays with no tap (Web Audio); otherwise the music player, which a phone may refuse.
    get context() { return ctx?.state || 'none'; },
    // The one audio clock of the page, made on first use: the cheer music plays on it too (one to wake by a tap,
    // one for the phone to pause and give back).
    audioContext() { return context(); },
    /** Start the clock if the phone stopped it (not while she speaks: then it starts by itself after). */
    wake() { if (ran) revive(); else if (ctx && !talking()) ctx.resume?.()?.catch?.(() => {}); },
    /** The music was started again this moment: for so many ms more the phone gives a new sentence no sound. */
    get settles() { return woke == null ? 0 : Math.max(0, SETTLE - (clock() - woke)); },
    // The AudioContext ran once since the page loaded: a pause of it is started again, no tap needed to ask.
    get ran() { return ran; },
    // Pause the AudioContext the way iPhone does when the microphone takes over (the full test).
    pauseLikePhone() { return ctx?.suspend?.(); },
    // The person has tapped, clicked or pressed a key since the page loaded (navigator.userActivation where the browser has it).
    get tapped() { const a = w?.navigator?.userActivation; return a ? Boolean(a.hasBeenActive) : tapped; },
  };
  // Decoded soundtracks, the last two (a show's music is about 10 MB decoded): prepare() fills it ahead, so the music
  // can start from 0 the moment the show does.
  function decode(src) {
    if (!decoded.has(src)) {
      decoded.set(src, load(src).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(bytes => new Promise((ok, no) => { const p = ctx.decodeAudioData(bytes, ok, no); p?.then?.(ok, no); }))
        .catch(error => { decoded.delete(src); throw error; }));
      while (decoded.size > 2) decoded.delete(decoded.keys().next().value);
    }
    return decoded.get(src);
  }
  // A soundtrack on the running AudioContext. It answers what the shows ask of a player (play, pause,
  // currentTime, removeAttribute/load to end it). Decoding takes a moment: it starts at the show's time then.
  function track(src, at, mine, loop = false) {
    let buffer = null, node = null, offset = 0, began = 0, want = true, ended = false;
    const gain = ctx.createGain(); gain.gain.value = muted ? 0 : 1; gain.connect(ctx.destination); gains.add(gain);
    const later = () => { waiting.delete(later); offset = Math.max(0, at()); start(); };
    const start = () => {
      if (!buffer || node || ended || !want) return;
      if (ctx.state !== 'running') { waiting.add(later); revive(); return; }
      waiting.delete(later);
      const o = loop ? Math.max(0, offset) % buffer.duration : Math.min(Math.max(0, offset), buffer.duration);
      node = ctx.createBufferSource(); node.buffer = buffer; node.loop = loop; node.connect(gain); node.start(0, o); began = ctx.currentTime - o;
    };
    const halt = () => { if (node) { offset = ctx.currentTime - began; try { node.stop(); } catch {} node = null; } };
    const follow = () => { if (node && !loop && Math.abs(at() - handle.currentTime) > .3) { halt(); offset = Math.max(0, at()); start(); } };
    following.add(follow);
    const handle = {
      get src() { return src; },
      play() { want = true; start(); return Promise.resolve(); },
      pause() { want = false; halt(); },
      get currentTime() { return node ? ctx.currentTime - began : offset; },
      set currentTime(t) { const was = Boolean(node); halt(); offset = Number(t) || 0; if (was) start(); },
      set muted(on) { gain.gain.value = on ? 0 : 1; },
      removeAttribute() { ended = true; following.delete(follow); waiting.delete(later); halt(); try { gain.disconnect(); } catch {} gains.delete(gain); },
      load() {},
    };
    decode(src)
      .then(decoded => { if (ended || mine !== plays) return; buffer = decoded; offset = Math.max(0, at()); start(); last = { src, via: 'webaudio' }; onRuntime('sound', { phase: 'webaudio' }); })
      .catch(error => onRuntime('sound', { phase: 'blocked', code: `webaudio: ${String(error?.message || error).slice(0, 60)}` }));
    return handle;
  }
  function element(src, at, mine, loop = false) {
      const a = make(); if (!a) return null;
      inUse = true; a.src = src; a.loop = loop; a.currentTime = 0; a.muted = muted;
      a.play()?.then?.(() => { music = true; done(); }, error => {
        onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' });
        if (mine === plays) { blocked = { a, at }; listen(); } // not a later show's
      });
      return a;
  }
}
