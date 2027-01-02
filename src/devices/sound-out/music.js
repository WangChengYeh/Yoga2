// iPhone (WebKit) plays sound only once a tap has started it (the person, 2026-12-12: 「使用iPhone 跑一次，
// 我都沒有聲音」; measured on iPhone 13, iOS 27.2: speechSynthesis.speak() outside a tap gives no start,
// end or error, and Audio.play() rejects with NotAllowedError). On the first tap, key or click anywhere:
// one empty utterance (after it, the coach's voice speaks at any time) and one silent play of the one
// music player the shows reuse (an element once played in a tap may play later with a new src).
import { createFloor } from './floor.js?v=0.21.37';
import { net } from '../net/index.js?v=0.21.37';
import { onDocument } from '../touch/index.js?v=0.21.37';
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
// Only the events that give the page a user activation on iPhone: touchend, click, keydown. pointerdown
// comes at the start of a touch, before the activation: unlocking there did nothing and used up the try.
const STILL = 900, LONG = 10000; // ms: between two looks a clock that runs has moved on; looks further apart than LONG say nothing (the app was away)
const SOON = 20000, READY = 2000; // ms: a show that is being built wants its music this long; it waits this long for the clock
const EVENTS = ['touchend', 'click', 'keydown'];

export function setupSoundUnlock({ window: w = globalThis.window, onRuntime = () => {}, floor = createFloor(), load = src => net.small(src, { fetch: (...a) => w.fetch(...a) }) } = {}) {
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
  // In the iPhone app a sound needs no tap: a clock that a call has stopped for good (interrupted) is left, and a new one goes on (issue 2526).
  const free = Boolean(w?.webkit?.messageHandlers?.yoga2Speech);
  let ran = false, hersAt = -Infinity; const waiting = new Set(), AFTER_HER = 1500;
  // When, and whether at all, is decided in floor.js: never while she speaks, and only if a soundtrack wants it.
  const renewed = new Set();     // soundtracks that have to come over to a new clock
  const clocks = new Set();      // told when the clock runs again or is another one (the dances' music)
  const following = new Set();   // soundtracks playing: after a stop they go on at the show's time
  // A clock can say 'running' and give no sound (the person's iPhone, 2026-12-31: silent after going between apps, and silent from then on). iPhone keeps the page's
  // sound and its 3D in one process of its own; taken away and begun anew, it may not start the sound again, and WebKit leaves the clock's state as it was. So the
  // state alone is not believed: a clock that stands still (look), or one from before such a loss (doubt), counts as stopped, and floor.js brings the music back.
  let deaf = null /* why the clock is not believed */, seen = null;
  const works = () => ctx?.state === 'running' && !deaf, believe = () => { deaf = null; seen = null; };
  const renew = () => { const old = ctx; ctx = null; if (!context()) { ctx = old; return; } believe(); onRuntime('sound', { phase: 'renewed', code: ctx.state }); try { old?.close?.()?.catch?.(() => {}); } catch {} for (const f of [...renewed]) f(); if (ctx.state === 'running') for (const f of [...waiting]) f(); for (const f of clocks) f(); };
  // In a browser a new clock takes a tap: there the same one is stopped and started, which opens the phone's sound anew.
  const start = () => { try { if (deaf) { if (free) renew(); else { believe(); ctx.suspend?.()?.catch?.(() => {}); } } ctx.resume?.()?.catch?.(() => {}); } catch {} };
  floor.clock({ state: () => (ctx?.state === 'running' && deaf ? 'deaf' : ctx?.state || 'closed'), start, ...(free ? { renew } : {}) });
  /** The clock is not to be believed any more: it stood still, or the phone took its sound away ('3d', 'reset'). Brought back at once if music is wanted, else before the next. */
  function doubt(why) { if (!ran || !ctx || ctx.state === 'closed') return; if (!deaf) { deaf = why; onRuntime('sound', { phase: 'deaf', code: why }); } floor.wake(); }
  /** Asked every few seconds while the app is in front (wish.js): does the clock go on? */
  function look(front = true) {
    if (!front || ctx?.state !== 'running') { seen = null; return; }
    if (deaf) { floor.wake(); return; }
    const at = clockNow(), t = ctx.currentTime;
    if (!seen || seen.of !== ctx || at - seen.at > LONG) { seen = { of: ctx, t, at }; setTimeout(() => look(!doc?.hidden), STILL + 100)?.unref?.(); return; }
    if (t > seen.t) seen = { of: ctx, t, at }; else if (at - seen.at >= STILL) doubt('still');
  }
  // A show is being built and will want its music: the clock runs before it begins. Asked for only at the first second, it
  // waits for her on a phone that has paused it, and a show where she talks from the start (看房) could be long over.
  let soonUntil = 0; const clockNow = () => (w?.performance || globalThis.performance).now();
  floor.wants(() => waiting.size > 0 || following.size > 0 || clockNow() < soonUntil);
  const running = ms => new Promise(ok => { const end = clockNow() + ms, look = () => (works() || clockNow() > end ? ok() : setTimeout(look, 50)); look(); });
  const revive = () => { if (ran) floor.wake(); };
  const context = () => {
    const C = w?.AudioContext || w?.webkitAudioContext;
    if (!ctx && typeof C === 'function') {
      try { ctx = new C(); } catch { ctx = null; }
      if (ctx) {
        const mine = ctx, changed = () => {
          if (ctx !== mine) return; // one that was left
          seen = null; if (ctx.state === 'running') { ran = true; for (const f of [...waiting]) f(); for (const f of following) f(); for (const f of clocks) f(); }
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
    if (ran && floor.hers) return; // a tap while she speaks must not cut her (issue 768); the next one will do
    if (!speech && w?.speechSynthesis && typeof w.SpeechSynthesisUtterance === 'function') {
      try { const u = new w.SpeechSynthesisUtterance(' '); w.speechSynthesis.speak(u); speech = true; } catch {}
    }
    // Web Audio runs once a tap has started it: then the page's sound is free, and no later tap may start anything again
    // (the tap on a choice is the moment she begins to speak): whether the music comes back is floor.js's.
    if (ran) { revive(); done(); return; }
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
    if (!speech || (!music && player && !ran) || blocked) return;
    if (listening) { for (const off of gestureOff) off(); gestureOff = []; listening = false; }
    if (!told) { told = true; onRuntime('sound', { phase: 'unlocked' }); }
  }
  // Each tap, key or click until the sound is free: unlock, and start a soundtrack that was refused.
  function onGesture() { tapped = true; if (blocked) { resume(); unlock({ silent: false }); } else unlock(); }
  function listen() { if (listening || !doc) return; listening = true; gestureOff = EVENTS.map(e => onDocument(doc, e, onGesture, true)); }
  listen();
  if (w?.addEventListener) for (const e of EVENTS) onDocument(w, e, () => { if (ran) floor.tap(); }, true); // every later tap starts a paused sound again, within the tap (floor.js tap, issue 1406)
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
    get unlocked() { return speech && (music || ran || !player); },
    // The soundtrack is waiting for a tap. An iPhone stops its clock while she speaks and starts it again after: that is no tap's to do.
    get blocked() { if (blocked) return true; if (ran && floor.hers) hersAt = clockNow(); if (!waiting.size) return false; return clockNow() - hersAt >= AFTER_HER; },
    resume,
    // The shows' soundtrack plays on this one element (play-levels.js); at(): where the show is now, s.
    // loop: again from its start when it ends, for a show without a fixed length (show-kit/play.js).
    // name: whose music it is (checks, the debug bundle): the address may be a blob of the place's pack and says nothing.
    play(src, { at = () => 0, loop = false, name = '' } = {}) {
      blocked = null; const mine = ++plays;
      if (ctx?.state === 'running') ran = true;
      if (ctx && (ctx.state === 'running' || ran) && ctx.state !== 'closed' && typeof w?.fetch === 'function') { revive(); return track(src, at, mine, loop, name); }
      return element(src, at, mine, loop, name);
    },
    // Fetch and decode a soundtrack ahead (null where Web Audio is not running: it then starts as before).
    prepare(src) { if (!ctx || ctx.state === 'closed' || typeof w?.fetch !== 'function') return Promise.resolve(null); soonUntil = clockNow() + SOON; revive(); return Promise.all([decode(src).catch(() => null), ran && running(READY)]).then(([buffer]) => buffer); },
    // The show ended: nothing waits for a tap any more.
    stop() { soonUntil = 0; blocked = null; inUse = false; plays++; waiting.clear(); },
    /** She has left the level: its decoded music goes too (a song of the 夜總會 is about 30 MB decoded, and two were kept for good). */
    forget() { decoded.clear(); },
    // The last soundtrack: { name, via, state, time } (checks, the debug bundle).
    get last() { return last; },
    // running: the shows' music plays with no tap (Web Audio); otherwise the music player, which a phone may refuse.
    get context() { return ctx?.state || 'none'; },
    /** tell(): the clock runs again after a stop, or is another one. */
    onClock(tell) { clocks.add(tell); },
    // The one audio clock of the page, made on first use: the cheer music plays on it too (one to wake by a tap,
    // one for the phone to pause and give back).
    audioContext() { return context(); },
    /** Start the clock if the phone stopped it (not while she speaks: then it starts by itself after). */
    wake() { if (ran) revive(); else if (ctx && !floor.hers) ctx.resume?.()?.catch?.(() => {}); },
    // The AudioContext ran once since the page loaded: a pause of it is started again, no tap needed to ask.
    get ran() { return ran; },
    look, doubt,
    /** Why the clock is not believed though it says that it runs, or null (the debug bundle). */
    get deaf() { return deaf; },
    // Pause the AudioContext the way iPhone does when the microphone takes over (the full test).
    pauseLikePhone() { return ctx?.suspend?.(); },
    // The person has tapped, clicked or pressed a key since the page loaded (navigator.userActivation where the browser has it).
    get tapped() { const a = w?.navigator?.userActivation; return a ? Boolean(a.hasBeenActive) : tapped; },
  };
  // Decoded soundtracks, the last two (a show's music is about 10 MB decoded), until she leaves the level (forget): prepare() fills it ahead, so the music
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
  function track(src, at, mine, loop = false, name = '') {
    let buffer = null, node = null, offset = 0, began = 0, want = true, ended = false;
    let gain = null; const plug = () => { if (gain) { gains.delete(gain); try { gain.disconnect(); } catch {} } gain = ctx.createGain(); gain.gain.value = muted ? 0 : 1; gain.connect(ctx.destination); gains.add(gain); }; plug();
    const over = () => { node = null; plug(); if (want && buffer && !ended) waiting.add(later); }; renewed.add(over);
    const later = () => { waiting.delete(later); offset = Math.max(0, at()); start(); };
    const start = () => {
      if (!buffer || node || ended || !want) return;
      if (!works()) { waiting.add(later); revive(); return; }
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
      removeAttribute() { ended = true; buffer = null; /* `last` still knows this one */ renewed.delete(over); following.delete(follow); waiting.delete(later); halt(); try { gain.disconnect(); } catch {} gains.delete(gain); },
      load() {},
    };
    const fetchIt = tries => decode(src)
      .then(decoded => { if (ended || mine !== plays) return; buffer = decoded; offset = Math.max(0, at()); start(); last = { name, via: 'webaudio', get state() { return node && works() ? 'playing' : ended ? 'over' : 'waiting'; }, get time() { return handle.currentTime; } }; onRuntime('sound', { phase: 'webaudio' }); })
      .catch(error => {
        onRuntime('sound', { phase: 'blocked', code: `webaudio: ${String(error?.message || error).slice(0, 60)}` });
        // It did not come: the whole show was silent, and nobody said so (issue 2442). Asked for again while the show goes on, and it joins in at its time.
        if (!ended && mine === plays && tries < 3) setTimeout(() => { if (!ended && mine === plays) fetchIt(tries + 1); }, 2000 * 2 ** tries);
      });
    fetchIt(0);
    return handle;
  }
  function element(src, at, mine, loop = false, name = '') {
      const a = make(); if (!a) return null;
      last = { name, via: 'element', get state() { return mine !== plays ? 'over' : a.paused ? 'waiting' : 'playing'; }, get time() { return a.currentTime; } };
      inUse = true; a.src = src; a.loop = loop; a.currentTime = 0; a.muted = muted;
      a.play()?.then?.(() => { music = true; done(); }, error => {
        onRuntime('sound', { phase: 'blocked', code: error?.name || 'play' });
        if (mine === plays) { blocked = { a, at }; listen(); } // not a later show's
      });
      return a;
  }
}
