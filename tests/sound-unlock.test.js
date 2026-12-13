import test from 'node:test';
import assert from 'node:assert/strict';
import { setupSoundUnlock } from '../src/sound-unlock.js';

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
