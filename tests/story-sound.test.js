import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { VoiceSession } from '../src/coach/talk/voice-session.js';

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

// Issues 783 and 784 (「沒有聲音」「這句沒聲音」): on the iPhone a sentence that began within about 0.3 s after the music was
// started again had no sound and no end. The phone here does the same, and a story of two lines must be heard whole.
// Time here is the test's own: nothing waits for real (two seconds of waiting broke the 5 s limit on a slow machine).
function ownTime(t) {
  const real = performance.now; t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); performance.now = () => Date.now(); t.after(() => { performance.now = real; });
  const settle = () => new Promise(r => setImmediate(r));
  return async ms => { await settle(); for (let left = ms; left > 0; left -= 10) { t.mock.timers.tick(Math.min(10, left)); await settle(); } if (!ms) { t.mock.timers.tick(0); await settle(); } };
}
test('a told story: the music does not come back between two lines, and a line waits while it has just come back', async t => {
  const wait = ownTime(t), w = fakeWindow(); let ctx, woke = -1e9, resumed = 0; const changed = [], lost = [], heard = [];
  w.AudioContext = class { constructor() { ctx = this; this.state = 'suspended'; } addEventListener(e, f) { changed.push(f); } resume() { resumed++; woke = performance.now(); this.state = 'running'; return Promise.resolve(); }
    createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; } };
  const synth = { speaking: false, cancel() {}, speak(u) { if (!u.text?.trim()) return; if (performance.now() - woke < 500) { lost.push(u.text); return; } heard.push(u.text); this.speaking = true; } };
  w.speechSynthesis = synth; w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  const out = createSoundOut({ window: w }); out.music.audioContext(); w.listeners.get('touchend')(); for (const f of changed) f(); const before = resumed; woke = -1e9; let music = true; out.floor.wants(() => music);
  synth.speak({ text: '旁白' }); ctx.state = 'interrupted'; for (const f of changed) f(); await wait(200);
  const tell = setInterval(() => out.speech.expect(250), 30); synth.speaking = false; await wait(560); assert.equal(resumed, before, 'the pause between two lines is not quiet');
  synth.speak({ text: '台詞' }); await wait(100); clearInterval(tell); synth.speaking = false; assert.deepEqual(lost, []); assert.equal(out.speech.settles, 0);
  await wait(900); assert.equal(resumed, before + 1, 'told: the music comes back'); assert.ok(out.speech.settles > 0 || performance.now() - woke > 800);
  // A line asked for just then waits until the sound has settled.
  ctx.state = 'suspended'; for (const f of changed) f(); while (resumed < before + 2) await wait(10);
  const session = new VoiceSession({ setTimer: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, Utterance: w.SpeechSynthesisUtterance, synthesis: synth, soundSettles: () => out.speech.settles, getActivation: () => ({ hasBeenActive: true }) });
  session.speak('下一句'); assert.deepEqual(lost, []); await wait(850); assert.deepEqual([lost, heard.at(-1)], [[], '下一句']); session.stop(false);
});
test('a play without music: the phone\'s sound is hers, whatever asks for the music\'s clock', async t => {
  const wait = ownTime(t), w = fakeWindow(); let ctx, resumed = 0; const changed = [];
  w.AudioContext = class { constructor() { ctx = this; this.state = 'suspended'; this.destination = {}; } addEventListener(e, f) { changed.push(f); } resume() { resumed++; this.state = 'running'; return Promise.resolve(); } createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; } };
  w.speechSynthesis = { speaking: false, speak() {}, cancel() {} }; w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  const out = createSoundOut({ window: w }); out.music.audioContext(); w.listeners.get('touchend')(); for (const f of changed) f(); const before = resumed;
  ctx.state = 'suspended'; for (const f of changed) f(); out.music.wake(); out.cheer.resume(); await wait(700);
  assert.equal(resumed, before); assert.equal(out.speech.settles, 0, 'so no line waits'); assert.equal(out.floor.wanted, false);
});
test('once the sound is free a later tap starts nothing: the tap on a choice is when she begins to speak', async () => {
  const w = fakeWindow({ blockMusic: true }); let ctx, resumed = 0; const changed = []; // the silent player is refused, as on the person's iPhone (unlocked: false)
  w.AudioContext = class { constructor() { ctx = this; this.state = 'suspended'; } addEventListener(e, f) { changed.push(f); } resume() { resumed++; this.state = 'running'; return Promise.resolve(); } createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; } };
  const out = createSoundOut({ window: w }), tap = w.listeners.get('touchend'); tap(); for (const f of changed) f(); await new Promise(r => setTimeout(r, 0)); const before = [resumed, w.played.length];
  ctx.state = 'suspended'; for (const f of changed) f(); tap(); tap(); assert.deepEqual([resumed, w.played.length], before); assert.equal(out.music.unlocked, true);
});
test('a show that begins with her talking has its music too: the clock runs before it begins (看房)', async t => {
  const wait = ownTime(t), w = fakeWindow(); let ctx, resumed = 0, speaking = false; const changed = [];
  w.AudioContext = class { constructor() { ctx = this; this.state = 'suspended'; this.destination = {}; } addEventListener(e, f) { changed.push(f); } resume() { resumed++; this.state = 'running'; for (const f of changed) f(); return Promise.resolve(); } createBuffer() { return {}; } createGain() { return { gain: {}, connect() {}, disconnect() {} }; } get currentTime() { return 1; } createBufferSource() { return { connect() {}, start() {} }; } decodeAudioData(b, ok) { ok({ duration: 30 }); } };
  w.speechSynthesis = { get speaking() { return speaking; }, speak() {}, cancel() {} }; w.SpeechSynthesisUtterance = class {}; w.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  const out = createSoundOut({ window: w, load: w.fetch }); out.music.audioContext(); w.listeners.get('touchend')(); await wait(0); ctx.state = 'suspended'; for (const f of changed) f();
  const before = resumed; await wait(600); assert.equal(resumed, before, 'nothing to play: left alone');
  const ready = out.music.prepare('shows/house/audio.mp3'); await wait(1000); await ready; speaking = true; assert.equal(ctx.state, 'running', 'before her first word'); assert.equal(resumed, before + 1);
  speaking = false; out.music.play('blob:http://x/2215d579', { name: 'house' }); await wait(20); assert.deepEqual([out.music.last.name, out.music.last.state], ['house', 'playing'], 'told by name: a blob address says nothing');
  out.music.stop();
});
