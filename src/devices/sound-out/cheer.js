// Cheer music behind the baseball cheer dances (the person, 2026-12-11: 「全壘打舞，安打舞，還有三振舞。
// 那個是不是要放一點音樂在背後啊？」). Made here with Web Audio, no files and no one's song: drums,
// claps and a little brass on the dance's own beat (play-motion.js). Every note is scheduled on the
// audio clock when the dance starts, so the music keeps time even when a frame stalls.

// The tempo and the hits of each dance, in seconds from its start (they match play-motion.js).
export const CHEERS = Object.freeze({
  // 全壘打: hops 1.2 a second, one full turn at 40 % of the dance: drums, brass fanfare, a crash at the turn.
  homerun: { beat: 1 / 2.4, turnAt: .4 },
  // 安打: a 0.83 s cycle of two claps, then fists up: claps on the claps, a bright chord on the fists.
  hit: { beat: 1 / 2.4, cycle: 1 / 1.2 },
  // 三振舞: thumbs-up pumps 4 a second, deadpan: low oom-pah bass and a woodblock.
  strikeout: { beat: .5 },
});

const NOTE = n => 440 * 2 ** ((n - 69) / 12); // MIDI note → Hz

/** The notes of a cheer, as plain data: [{ at, kind, ... }]; at is seconds from the start. */
export function cheerScore(style, seconds) {
  const cheer = CHEERS[style];
  if (!cheer || !(seconds > 0)) return [];
  const out = [], end = seconds - .05, push = (at, kind, extra = {}) => { if (at >= 0 && at < end) out.push({ at, kind, ...extra }); };
  const { beat } = cheer;
  if (style === 'homerun') {
    push(0, 'crash');
    // A fanfare every two bars (8 beats): G C E G – E G (C major), over kick on every beat, snare on 2 and 4.
    const riff = [[0, 67, 1], [1, 72, 1], [2, 76, 1], [3, 79, 2], [5, 76, 1], [6, 79, 2]];
    for (let i = 0; i * beat < end; i++) {
      push(i * beat, 'kick');
      if (i % 2 === 1) push(i * beat, 'snare');
      push((i + .5) * beat, 'hat');
    }
    for (let bar = 0; bar * 8 * beat < end; bar += 1) for (const [b, n, len] of riff) push((bar * 8 + b) * beat, 'brass', { note: n, length: len * beat * .9 });
    push(seconds * cheer.turnAt, 'crash');
  } else if (style === 'hit') {
    const { cycle } = cheer;
    for (let c = 0; c * cycle < end; c++) {
      const t0 = c * cycle;
      push(t0, 'kick');
      push(t0 + cycle * .125, 'clap'); push(t0 + cycle * .375, 'clap');
      // Fists up: a bright major chord, a step higher every other cycle.
      const root = c % 2 ? 74 : 72;
      for (const n of [root, root + 4, root + 7]) push(t0 + cycle * .5, 'brass', { note: n, length: cycle * .4 });
      push(t0 + cycle * .5, 'kick'); push(t0 + cycle * .5, 'snare');
    }
  } else if (style === 'strikeout') {
    // Oom-pah: low note on the beat, the fifth on the off-beat, a woodblock tick in between.
    const bass = [43, 50, 43, 50, 41, 48, 43, 50];
    for (let i = 0; i * beat < end; i++) {
      push(i * beat, 'tuba', { note: bass[i % bass.length], length: beat * .45 });
      push((i + .5) * beat, 'block');
      if (i % 4 === 3) push((i + .75) * beat, 'block');
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Plays cheers; start(style, seconds) → stops what was playing first. */
/** shared(): the page's one audio clock (devices/sound-out/music.js); without it (a test) it makes its own. */
export function createCheerMusic({ AudioContextImpl = globalThis.AudioContext || globalThis.webkitAudioContext, volume = .32, shared = null, wake = null /* the page's one clock is started by its owner */ } = {}) {
  let ctx = null, master = null, playing = null, noise = null, muted = false, held = null;
  function context() {
    if (!shared && !AudioContextImpl) return null;
    if (!ctx) {
      // Not navigator.audioSession.type = 'playback' (it would make the silent switch not mute this):
      // on iPhone it is the whole page's audio, and 'playback' stops the microphone.
      ctx = shared ? shared() : new AudioContextImpl();
      if (!ctx) return null;
      const squash = ctx.createDynamicsCompressor(); squash.connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = muted ? 0 : volume; master.connect(squash);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') { if (wake) wake(); else ctx.resume().catch(() => {}); }
    return ctx;
  }
  // One sound into `out` at time t.
  function sound(out, n, t) {
    const env = (g, peak, attack, decay) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.001, t + attack + decay); };
    const node = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); return o; };
    const hiss = (filterType, freq, peak, decay) => {
      const s = ctx.createBufferSource(); s.buffer = noise;
      const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
      const g = ctx.createGain(); env(g, peak, .002, decay);
      s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + decay + .05); return s;
    };
    if (n.kind === 'kick') { const o = node('sine', 150); o.frequency.exponentialRampToValueAtTime(45, t + .12); const g = ctx.createGain(); env(g, 1, .003, .25); o.connect(g).connect(out); o.start(t); o.stop(t + .3); return [o]; }
    if (n.kind === 'snare') return [hiss('highpass', 1200, .45, .14)];
    if (n.kind === 'clap') return [hiss('bandpass', 1500, .7, .09), hiss('bandpass', 1500, .5, .12)];
    if (n.kind === 'hat') return [hiss('highpass', 7000, .18, .04)];
    if (n.kind === 'crash') return [hiss('highpass', 4000, .4, 1.2)];
    if (n.kind === 'block') { const o = node('triangle', 1100); const g = ctx.createGain(); env(g, .35, .001, .05); o.connect(g).connect(out); o.start(t); o.stop(t + .08); return [o]; }
    if (n.kind === 'brass' || n.kind === 'tuba') {
      const o = node(n.kind === 'tuba' ? 'square' : 'sawtooth', NOTE(n.note));
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(n.kind === 'tuba' ? 500 : 900, t); f.frequency.linearRampToValueAtTime(n.kind === 'tuba' ? 400 : 2600, t + .05);
      const g = ctx.createGain(), peak = n.kind === 'tuba' ? .35 : .22;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .02); g.gain.setValueAtTime(peak * .8, t + Math.max(.03, n.length - .05)); g.gain.linearRampToValueAtTime(0, t + n.length);
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + n.length + .02); return [o];
    }
    return [];
  }
  function stop() {
    if (!playing || !ctx) { playing = null; return; }
    const { out, sources } = playing, now = ctx.currentTime;
    out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(out.gain.value, now); out.gain.linearRampToValueAtTime(0, now + .15);
    for (const s of sources) { try { s.stop(now + .2); } catch { /* already stopped */ } }
    setTimeout(() => out.disconnect(), 400);
    playing = null;
  }
  function start(style, seconds, { from = 0 } = {}) {
    stop();
    held = null; // a new cheer: nothing waits to go on
    if (muted) return false;
    const score = cheerScore(style, seconds).filter(n => n.at >= from);
    if (!score.length || !context()) return false;
    const out = ctx.createGain(); out.connect(master);
    const t0 = ctx.currentTime + .03 - from, sources = [];
    for (const n of score) sources.push(...sound(out, n, t0 + n.at));
    playing = { style, seconds, out, sources, began: ctx.currentTime - from };
    if (ctx.state !== 'running') wake?.(); // now that there is something to play (floor.js)
    return true;
  }
  // A tap: make and wake the audio clock inside it (issue 227). iPhone starts an AudioContext only in a
  // tap; a dance started by voice made it outside one, and the cheer music stayed silent.
  function prime() { const c = context(); return Boolean(c && c.state === 'running'); }
  // The sound wish (media-wish.js): off silences at once; resume() wakes a clock the system suspended.
  function setMuted(on) { muted = Boolean(on); if (muted) { held = null; stop(); } if (master && ctx) master.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime); }
  function resume() {
    if (held) { const h = held; held = null; start(h.style, h.seconds, { from: h.at }); return null; }
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') return wake ? wake() : ctx.resume().catch(() => {});
    return null;
  }
  // Everything is paused (pause.js): the music stops where it is and goes on from there. On the shared clock it
  // stops its own notes and remembers the place (stopping the clock would stop a show's music with it, and the
  // clock's keeper would start it again at once); on a clock of its own it stops the clock.
  function suspend() {
    if (shared) { if (playing && ctx) { held = { style: playing.style, seconds: playing.seconds, at: Math.max(0, ctx.currentTime - playing.began) }; stop(); } return null; }
    if (ctx && ctx.state === 'running') return ctx.suspend().catch(() => {});
    return null;
  }
  return { start, stop() { held = null; stop(); } /* also what waits for the end of a pause */, prime, setMuted, resume, suspend, get muted() { return muted; },
    /** A cheer is on: the clock must run for it. */ get wants() { return Boolean(held || (playing && ctx && ctx.currentTime - playing.began < playing.seconds)); },
    get state() { return ctx?.state || 'none'; }, get playing() { return playing?.style || null; }, get held() { return held?.style || null; } };
}
