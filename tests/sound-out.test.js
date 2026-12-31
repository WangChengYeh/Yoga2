import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundOut } from '../src/devices/sound-out/index.js';

// docs/MODULES.md, issue 584: one way out for everything the person hears.
function device(win = {}) {
  const log = [], music = { setMuted: on => log.push(`music ${on}`), context: 'running', blocked: false, ran: true, tapped: true, last: null };
  const cheer = { setMuted: on => log.push(`cheer ${on}`), state: 'running', resume: () => log.push('cheer resume') };
  return { log, out: createSoundOut({ window: win, makeMusic: () => music, makeCheer: () => cheer }), music, cheer };
}

test('sound out: 聲音：關 silences the shows\' music, the cheer music and her voice together', () => {
  const win = { speechSynthesis: { cancel: () => said.push('cancel'), speaking: true }, SpeechSynthesisUtterance: class {} }, said = [];
  const { out, log } = device(win);
  assert.equal(out.muted, false); assert.equal(out.speech.supported, true); assert.equal(out.speech.speaking, true);
  out.setMuted(true);
  assert.deepEqual(log, ['music true', 'cheer true']); assert.deepEqual(said, ['cancel']); assert.equal(out.muted, true);
  out.setMuted(false);
  assert.deepEqual(log.slice(2), ['music false', 'cheer false']); assert.deepEqual(said, ['cancel'], 'turning the sound on cancels nothing');
});

test('sound out: a browser with no voice is not an error', () => {
  const { out } = device({});
  assert.equal(out.speech.supported, false); assert.equal(out.speech.synthesis, null);
  out.speech.cancel(); out.setMuted(true);
  assert.deepEqual(out.diagnostics, { muted: true, coachHeard: false, musicHeard: false, music: { context: 'running', deaf: null, blocked: false, ran: true, tapped: true, last: null }, cheer: 'running', floor: { wanted: false, hers: false, waiting: false, music: 'none' }, speech: false });
});

test('sound out: the same cheer music and the same music player are what the others get', () => {
  const { out, music, cheer } = device({});
  assert.equal(out.music, music); assert.equal(out.cheer, cheer);
});

// docs/MODULES.md: one audio clock for the page. The cheer music plays on the shows' clock; paused, it stops its own
// notes and goes on from the same place (it never stops the clock, which a show's music is on too).
test('sound out: the cheer music plays on the shows\' audio clock, and pauses without stopping it', async () => {
  const { createCheerMusic } = await import('../src/devices/sound-out/cheer.js');
  let made = 0, suspended = 0;
  const node = () => ({ connect(x) { return x; }, disconnect() {}, start() {}, stop() {}, gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} }, frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, Q: { value: 0 }, type: '' });
  const clock = { state: 'running', currentTime: 10, sampleRate: 8000, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node, createDynamicsCompressor: node, createBufferSource: () => ({ ...node(), buffer: null }), createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), suspend() { suspended++; return Promise.resolve(); }, resume() { return Promise.resolve(); } };
  const cheer = createCheerMusic({ AudioContextImpl: function () { made++; }, shared: () => clock });
  assert.equal(cheer.start('homerun', 10), true);
  assert.equal(made, 0, 'it made a clock of its own'); assert.equal(cheer.state, 'running'); assert.equal(cheer.playing, 'homerun');
  clock.currentTime = 13; cheer.suspend();
  assert.equal(suspended, 0, 'it stopped the shared clock'); assert.equal(cheer.playing, null); assert.equal(cheer.held, 'homerun');
  clock.currentTime = 60; cheer.resume();
  assert.equal(cheer.playing, 'homerun'); assert.equal(cheer.held, null);
  clock.currentTime = 61; cheer.suspend(); cheer.setMuted(true); cheer.resume();
  assert.equal(cheer.playing, null, 'sound off while paused: nothing starts again');
});

test('sound out: the device hands the cheer music the shows\' clock', () => {
  let got = null;
  const clock = { state: 'running' };
  const out = createSoundOut({ window: {}, makeMusic: () => ({ setMuted() {}, audioContext: () => clock }), makeCheer: options => { got = options; return { setMuted() {} }; } });
  assert.equal(got.shared(), clock); assert.ok(out);
});

test('issue 835: 聲音：關 in the middle of a sentence ends it at the speaker, who then knows that it is over', () => {
  const win = { speechSynthesis: { cancel: () => said.push('cancel'), speaking: true }, SpeechSynthesisUtterance: class {} }, said = [];
  const { out } = device(win); out.speech.spokenBy(() => said.push('the speaker stops'));
  out.setMuted(true); assert.deepEqual(said, ['the speaker stops'], 'not cut behind its back');
});
