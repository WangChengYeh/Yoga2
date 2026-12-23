import test from 'node:test';
import assert from 'node:assert/strict';
import { setupSoundUnlock } from '../src/devices/sound-out/music.js';
import { readFileSync } from 'node:fs';
import { createFloor } from '../src/devices/sound-out/floor.js';
import { ownTime } from './own-time.js';

function fakeWindow({ blockMusic = false } = {}) {
  const listeners = new Map(), spoken = [], played = [];
  class Audio { constructor() { this.src = ''; this.paused = true; } setAttribute() {} play() { played.push(this.src); if (blockMusic) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
  return {
    spoken, played, listeners,
    Audio, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { speak: u => spoken.push(u) },
    document: { addEventListener: (e, f) => listeners.set(e, f), removeEventListener: (e, f) => { if (listeners.get(e) === f) listeners.delete(e); } },
  };
}

test('the first tap starts speech and the music player, then stops listening', async () => {
  const w = fakeWindow(), log = [], sound = setupSoundUnlock({ window: w, onRuntime: (t, d) => log.push(d.phase) });
  assert.equal(sound.unlocked, false);
  assert.ok(!w.listeners.has('pointerdown') && w.listeners.has('touchend') && w.listeners.has('click'));
  w.listeners.get('touchend')();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(w.spoken.length, 1);
  assert.equal(w.played.length, 1);
  assert.equal(sound.unlocked, true);
  assert.equal(w.listeners.size, 0);
  assert.deepEqual(log, ['unlocked']);
});
test('the show plays on that same player; a blocked play is logged, not thrown', async () => {
  const w = fakeWindow({ blockMusic: true }), log = [], sound = setupSoundUnlock({ window: w, onRuntime: (t, d) => log.push(d.phase + (d.code ? ':' + d.code : '')) });
  const a = sound.play('./public/shows/beach/audio.m4a'), b = sound.play('./public/shows/gym/audio.m4a');
  assert.equal(a, b); assert.equal(b.src, './public/shows/gym/audio.m4a');
  await new Promise(r => setTimeout(r, 0));
  assert.ok(log.includes('blocked:NotAllowedError'));
  // Still listening for a tap while the music is blocked.
  w.listeners.get('click')(); await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.unlocked, false); assert.ok(w.listeners.has('click'));
});
test('no window (tests, workers): nothing breaks', () => {
  const sound = setupSoundUnlock({ window: undefined });
  assert.equal(sound.play('x'), null);
});

test('a touch event without the user activation does nothing; the next one with it unlocks', async () => {
  const w = fakeWindow(); w.navigator = { userActivation: { isActive: false } };
  const sound = setupSoundUnlock({ window: w });
  w.listeners.get('touchend')(); await new Promise(r => setTimeout(r, 0));
  assert.equal(w.spoken.length, 0); assert.equal(w.played.length, 0); assert.equal(sound.unlocked, false);
  w.navigator.userActivation.isActive = true;
  w.listeners.get('click')(); await new Promise(r => setTimeout(r, 0));
  assert.equal(w.spoken.length, 1); assert.equal(sound.unlocked, true);
});
test('a refused show sound starts on the next tap, at the show\'s own time (「夜市格鬥沒有聲音」)', async () => {
  let block = true;
  const w = fakeWindow(), log = [], sound = setupSoundUnlock({ window: w, onRuntime: (t, d) => log.push(d.phase) });
  w.Audio.prototype.play = function () { w.played.push(this.src); return block ? Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })) : Promise.resolve(); };
  let now = 7.5;
  const a = sound.play('./public/shows/fighter/audio.m4a', { at: () => now });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.blocked, true);
  assert.ok(w.listeners.has('touchend'), 'waiting for a tap');
  block = false; w.listeners.get('touchend')(); await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.blocked, false);
  assert.equal(a.currentTime, 7.5);
  assert.equal(w.played.at(-1), './public/shows/fighter/audio.m4a');
  assert.ok(log.includes('resumed'));
  // The show ended before a tap: nothing is started later.
  block = true; sound.play('./public/shows/gym/audio.m4a'); await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.blocked, true); sound.stop(); assert.equal(sound.blocked, false);
});

// The person, 2026-12-13 (夜市格鬥, 聲音：開, and a 開啟聲音 button anyway): 「聲音都已經開啟，表演就直接有聲音」.
test('after the first tap a show plays through Web Audio, with no tap and no 開啟聲音 button', async () => {
  const w = fakeWindow({ blockMusic: true }), log = [], started = [], gains = [];
  w.fetch = async src => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8), src });
  w.AudioContext = class {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start: (when, offset) => started.push(offset ?? 0), stop() {} }; }
    createGain() { const g = { gain: { value: 1 }, connect() {}, disconnect() {} }; gains.push(g); return g; }
    decodeAudioData() { return Promise.resolve({ duration: 30 }); }
  };
  const sound = setupSoundUnlock({ window: w, onRuntime: (t, d) => log.push(d.phase) });
  w.listeners.get('touchend')(); await new Promise(r => setTimeout(r, 0));
  const a = sound.play('./shows/night-market/audio.m4a', { at: () => 2 });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.blocked, false, 'nothing waits for a tap');
  assert.deepEqual(started, [0, 2], 'the unlock blip, then the soundtrack at the show\'s own time');
  assert.ok(log.includes('webaudio'));
  sound.setMuted(true); assert.equal(gains.at(-1).gain.value, 0, '聲音：關 mutes it');
  a.pause(); a.currentTime = 5; a.play(); assert.equal(started.at(-1), 5, 'held and resumed at a time (holdShow)');
  a.removeAttribute('src'); a.load();
});
test('without a running AudioContext the show falls back to the music player (and its 開啟聲音)', async () => {
  const w = fakeWindow({ blockMusic: true }), sound = setupSoundUnlock({ window: w });
  sound.play('./shows/gym/audio.m4a'); await new Promise(r => setTimeout(r, 0));
  assert.equal(sound.blocked, true);
});
test('issue 337: tapped says whether the person has tapped since the page loaded', () => {
  const w = fakeWindow(), sound = setupSoundUnlock({ window: w });
  assert.equal(sound.tapped, false); w.listeners.get('click')(); assert.equal(sound.tapped, true);
  const w2 = fakeWindow(); w2.navigator = { userActivation: { isActive: false, hasBeenActive: true } };
  assert.equal(setupSoundUnlock({ window: w2 }).tapped, true, 'the browser knows best');
});
// Issue 337, the person: 「放完音樂為什麼要關閉？下次進來又要再點」: iPhone pauses the AudioContext (microphone,
// another sound); once it has run, it is started again by itself, and a show asked for meanwhile waits for it.
test('issue 337: once the sound ran, a paused AudioContext is started again and the next show needs no tap', async t => {
  const wait = ownTime(t);
  const w = fakeWindow({ blockMusic: true }), started = [], resumes = [], win = new Map(), tick = () => wait(0);
  w.addEventListener = (e, f) => win.set(e, f);
  w.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  let canRun = true, ctx = null;
  w.AudioContext = class {
    constructor() { ctx = this; this.state = 'suspended'; this.currentTime = 0; this.destination = {}; this.on = []; }
    addEventListener(e, f) { this.on.push(f); }
    set(state) { this.state = state; for (const f of this.on) f(); }
    resume() { resumes.push(this.state); if (canRun) this.set('running'); return Promise.resolve(); }
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start: (when, offset) => started.push(offset ?? 0), stop() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    decodeAudioData() { return Promise.resolve({ duration: 30 }); }
  };
  const sound = setupSoundUnlock({ window: w });
  w.listeners.get('touchend')(); await tick();
  sound.play('./shows/a.m4a'); await tick(); sound.stop();
  assert.equal(sound.ran, true);
  // After the show the microphone takes over: iPhone interrupts the context; it is asked to run again at once.
  canRun = false; const asked = resumes.length; ctx.set('interrupted');
  await wait(450);
  assert.ok(resumes.length > asked, 'started again by itself');
  // The next show, while it still cannot run: no tap wait, it waits for the context and starts at the show's time.
  let now = 4; const n = started.length;
  sound.play('./shows/b.m4a', { at: () => now }); await tick();
  assert.equal(started.length, n, 'not playing into a paused context');
  assert.equal(sound.blocked, true, 'the 開啟聲音 button shows while it waits');
  now = 6; canRun = true; win.get('touchend')(); await wait(450);
  assert.equal(started.at(-1), 6, 'a tap anywhere starts it at the show\'s own time');
  assert.equal(sound.blocked, false);
});

test('the sound check, 2026-12-14: a soundtrack prepared ahead starts from 0 the moment the show does, fetched once', async () => {
  const w = fakeWindow({ blockMusic: true }), started = [], fetched = [];
  w.fetch = async src => { fetched.push(src); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  w.AudioContext = class {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start: (when, offset) => started.push(offset ?? 0), stop() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    decodeAudioData() { return new Promise(r => setTimeout(() => r({ duration: 30 }), 30)); }   // decoding takes a while
  };
  const sound = setupSoundUnlock({ window: w, onRuntime: () => {} });
  w.listeners.get('touchend')(); await new Promise(r => setTimeout(r, 0));
  const blip = started.length;
  assert.ok(await sound.prepare('./shows/fighter/audio.mp3'), 'decoded ahead');
  const showStarted = Date.now();
  sound.play('./shows/fighter/audio.mp3', { at: () => (Date.now() - showStarted) / 1000 });
  await new Promise(r => setTimeout(r, 0));
  assert.ok(started.length > blip && started.at(-1) < .02, `from the start (${started.at(-1)} s)`);
  assert.equal(fetched.filter(f => /fighter/.test(f)).length, 1, 'fetched once');
});

// 2026-12-16, trying a show that asks (its music goes round): the second tap put the silent sound on the player that was
// still set to repeat, and the page hung for good.
test('a soundtrack that goes round: the taps during the show leave it alone, and the silent sound never repeats', async () => {
  const w = fakeWindow(), sound = setupSoundUnlock({ window: w }), tap = async () => { w.listeners.get('click')?.(); await new Promise(r => setTimeout(r, 0)); };
  const a = sound.play('./show.mp3', { loop: true }); assert.equal(a.loop, true); await tap(); await tap();
  assert.equal(a.src, './show.mp3'); assert.equal(a.loop, true);
  const w2 = fakeWindow({ blockMusic: true }), s2 = setupSoundUnlock({ window: w2 }), b = s2.play('./show.mp3', { loop: true }); await new Promise(r => setTimeout(r, 0)); s2.stop(); w2.listeners.get('click')(); assert.equal(b.loop, false); assert.notEqual(b.src, './show.mp3');
});

// Issue 768 (「語音斷的」, iPhone): starting the music's clock again while she speaks cut her sentence, and its end never came.
test('the phone stops the music for her voice: it starts again when she has finished, not before', async t => {
  const wait = ownTime(t);
  const w = fakeWindow(); let ctx, resumed = 0, speaking = false; const changed = [];
  w.AudioContext = class { constructor() { ctx = this; this.state = 'suspended'; } addEventListener(e, f) { changed.push(f); } resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
    createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; } };
  const floor = createFloor({ talking: () => speaking }), sound = setupSoundUnlock({ window: w, floor }); let cheer = true; floor.wants(() => cheer);
  w.listeners.get('touchend')(); for (const f of changed) f(); const before = resumed;
  speaking = true; ctx.state = 'interrupted'; for (const f of changed) f(); sound.wake();
  await wait(300); assert.equal(resumed, before, 'she is speaking');
  speaking = false; await wait(500); assert.equal(resumed, before + 1); assert.equal(ctx.state, 'running');
  // Issue 775: a tap wakes the stopped clock and her line starts 40 ms later: the line wins.
  ctx.state = 'suspended'; sound.wake(); assert.equal(resumed, before + 1, 'not at once'); setTimeout(() => { speaking = true; }, 40);
  await wait(900); assert.equal(resumed, before + 1, 'her line came first');
  speaking = false; await wait(500); assert.equal(resumed, before + 2);
  // Issues 783 and 784: nothing to play: stopped, it is left alone, whoever asks.
  cheer = false; ctx.state = 'suspended'; for (const f of changed) f(); sound.wake(); w.listeners.get('touchend')?.(); await wait(600); assert.equal(resumed, before + 2);
});

// Issue 1406 (the iPhone app, 「沙灘排球沒有聲音」): the microphone coming on stopped the page's sound; every later try to start it
// came on a timer, outside a tap, where an iPhone keeps it suspended. A tap starts it within the tap, unless she is speaking.
test('issue 1406: a tap starts the stopped music at once, within the tap; while she speaks it waits for her', () => {
  let speaking = false, state = 'suspended', starts = 0;
  const floor = createFloor({ talking: () => speaking }); floor.clock({ state: () => state, start: () => { starts++; } }); floor.wants(() => true);
  floor.tap(); assert.equal(starts, 1, 'started inside the tap, no timer between');
  speaking = true; floor.tap(); assert.equal(starts, 1, 'she goes first: not while she speaks');
  speaking = false; state = 'running'; floor.tap(); assert.equal(starts, 1, 'a running sound is left alone');
  state = 'suspended'; const quiet = createFloor({ talking: () => false }); quiet.clock({ state: () => state, start: () => { starts++; } }); quiet.wants(() => false);
  quiet.tap(); assert.equal(starts, 1, 'no music wanted: nothing started');
  assert.match(readFileSync('src/devices/sound-out/music.js', 'utf8'), /onDocument\(w, e, \(\) => \{ if \(ran\) floor\.tap\(\); \}, true\)/, 'music.js hands every later tap to floor.tap');
});

test('issue 1981: an iPhone stops the music\'s clock while she speaks: no 「開啟聲音」 for that, nor between two of her sentences; quiet, and it still does not start: the button', async () => {
  let now = 0, hers = false, state = 'running'; const w = fakeWindow({ blockMusic: true }), floor = { ...createFloor(), clock() {}, wants() {}, wake() {}, tap() {}, get hers() { return hers; } };
  w.performance = { now: () => now }; w.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  w.AudioContext = class { get state() { return state; } get currentTime() { return now / 1000; } destination = {}; resume() { return Promise.resolve(); } createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {}, stop() {} }; } createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } decodeAudioData() { return Promise.resolve({ duration: 30 }); } };
  const sound = setupSoundUnlock({ window: w, floor, load: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) }), tick = () => new Promise(r => setTimeout(r, 5)); w.listeners.get('touchend')(); await tick();
  hers = true; state = 'suspended'; sound.play('./shows/gym/audio.m4a', { at: () => 1 }); await tick();
  assert.equal(sound.blocked, false, 'she speaks'); hers = false; now += 700; assert.equal(sound.blocked, false, 'between two sentences'); hers = true; assert.equal(sound.blocked, false); hers = false; now += 1600; assert.equal(sound.blocked, true, 'quiet, and it did not start');
  // Her answer to a question while the show waits: nothing asks for its sound until she is done (issue 2050).
  sound.stop?.(); hers = true; assert.equal(sound.blocked, false); hers = false; now += 100; sound.play('./shows/gym/audio.m4a', { at: () => 2 }); await tick(); assert.equal(sound.blocked, false, 'just after her answer: no button for a moment'); now += 1600; assert.equal(sound.blocked, true);
});
