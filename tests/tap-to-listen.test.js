// An iPhone with a song on and no mouth in sight: a tap on the microphone stops the song and listens (devices/mic/tap.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapToListen, createHearing, micNeeded } from '../src/devices/mic/index.js';
import { createPause } from '../src/flow/pause.js';
import { setupDefaultMedia } from '../src/flow/default-media.js';

function phone({ plays = true } = {}) {
  let t = 0; const at = { plays }, song = [], pause = createPause({ now: () => t }); pause.register('show', { pause: () => song.push('stops'), resume: () => song.push('goes on') });
  const tap = createTapToListen({ can: () => at.plays, hold: r => pause.hold(r), release: r => pause.release(r), now: () => t }), hearing = createHearing({ hold: r => pause.hold(r), release: r => pause.release(r), onChange: on => tap.heard(on) });
  const needed = () => micNeeded({ silencesMusic: true, musicPlaying: at.plays, asked: tap.listening }), run = (ms, o) => { for (const end = t + ms; t < end;) { t += 100; tap.tick(o); } };
  return { at, song, pause, tap, hearing, needed, run };
}
test('issue 2477: a tap stops the song and the microphone is needed; said and answered, both end, however long the answer takes', () => {
  const p = phone(); assert.equal(p.needed(), false); assert.equal(p.tap.start(), true); assert.deepEqual([p.needed(), ...p.song], [true, 'stops']); p.run(3000, { open: true });
  p.hearing.started(); p.run(40000, { open: true }); assert.deepEqual([p.needed(), ...p.song], [true, 'stops']); assert.equal(p.tap.stop(), false, 'a tap while she answers cuts nothing'); assert.equal(p.tap.start(), false);
  p.hearing.ended(); assert.deepEqual([p.needed(), p.pause.paused, ...p.song], [false, false, 'stops', 'goes on']);
});
test('issue 2477: nothing said for 8 s, tapped again, refused, never opened, or the song is over: it all goes on', () => {
  const p = phone(), goes = (what, min, max, o) => { p.song.length = 0; p.at.plays = true; p.tap.start(); what?.(); let ms = 0; while (p.tap.listening && ms < 60000) { p.run(100, o); ms += 100; } assert.deepEqual(p.song, ['stops', 'goes on']); assert.ok(ms >= min && ms <= max, String(ms)); assert.equal(p.needed(), !p.at.plays); };
  goes(null, 8000, 8300, { open: true }); goes(() => p.tap.stop(), 0, 0); goes(null, 100, 100, { refused: true }); goes(null, 12000, 12200, {}); goes(() => { p.at.plays = false; }, 100, 100, { open: true });
  p.at.plays = false; assert.equal(p.tap.start(), false, 'nothing to stop'); assert.equal(p.tap.state, '');
});
test('issue 2477: the button: with a song on it listens and never turns the microphone off; turned off, it is turned on and listens; without a song it is the switch it was', () => {
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { dataset: {}, on: {}, setAttribute() {}, addEventListener(type, fn) { this.on[type] = fn; } }); return nodes.get(id); }, store = value => ({ value, decided: true, set(v) { this.value = v; } });
  const p = phone(), mic = { active: false, phase: 'off' }, wish = store(true), voice = { get mediaStatus() { return mic; }, enableListening() { mic.active = true; mic.phase = 'listening'; }, disableListening() { mic.active = false; mic.phase = 'off'; } };
  const c = setupDefaultMedia({ document: { hidden: false, getElementById: node, addEventListener() {} }, camera: { mediaStatus: { phase: 'idle', open: false } }, voice, tapToListen: p.tap, need: () => ({ camera: true, mic: p.needed() }), wishStore: store(false), micStore: wish, micOwn: store(true), setInterval: () => null }), press = id => node(id).on.click({ type: 'click' });
  assert.deepEqual([mic.active, node('mic-toggle').dataset.tap], [false, 'can']); press('mic-toggle'); assert.deepEqual([mic.active, wish.value, node('mic-toggle').dataset.tap, ...p.song], [true, true, 'listening', 'stops']);
  press('mic-toggle'); assert.deepEqual([mic.active, wish.value, ...p.song], [false, true, 'stops', 'goes on']);
  press('voice-toggle'); assert.equal(wish.value, false, 'the menu turns it off'); p.song.length = 0; press('mic-toggle'); assert.deepEqual([mic.active, wish.value, ...p.song], [true, true, 'stops']); p.tap.stop();
  p.at.plays = false; c.check(); assert.equal(mic.active, true); press('mic-toggle'); assert.deepEqual([mic.active, wish.value], [false, false]); c.dispose();
});
