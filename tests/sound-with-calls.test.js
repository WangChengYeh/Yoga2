// Yoga sounds together with other apps and never cuts a call; the microphone is a call's first, then the AI's that is let in, then Yoga's own
// (ChengYeh, 2026-12-26). The page's rules are run; the iPhone's one owner of the sound is read in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createSoundSession } from '../src/devices/platform/sound-session.js';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { mediaActions } from '../src/devices/platform/media-wish.js';

const app = (more = {}) => { const w = new EventTarget(), sent = []; Object.assign(w, { sent, navigator: { audioSession: { type: 'auto' } }, webkit: { messageHandlers: { yoga2Speech: { postMessage: m => sent.push(m.cmd) } } } }, more); return w; };
const says = (w, on) => w.dispatchEvent(Object.assign(new Event('app-call'), { detail: { on } }));

test('issue 2477: in the app the page mixes and learns of a call; a web page keeps its own ways', () => {
  const w = app(), heard = [], s = createSoundSession({ window: w }); s.on(on => heard.push(on));
  assert.equal(w.navigator.audioSession.type, 'ambient'); assert.deepEqual(w.sent, ['look']); assert.equal(s.call, false);
  says(w, true); says(w, true); assert.equal(s.call, true); says(w, false); assert.deepEqual(heard, [true, false]);
  s.microphoneOff(); assert.deepEqual(w.sent, ['look', 'off']);
  const web = app({ webkit: undefined }); assert.equal(createSoundSession({ window: web }).call, false); assert.equal(web.navigator.audioSession.type, 'auto', 'there the microphone is the page\'s');
});

test('issue 2477: during a call the microphone is shut and the wish stays; after it, it opens by itself', () => {
  const at = (call, open) => mediaActions({ wish: true, micWish: true, need: { camera: true, mic: !call }, camera: { open: true }, mic: { open } });
  assert.deepEqual(at(true, true), ['mic-stop']); assert.deepEqual(at(true, false), []); assert.deepEqual(at(false, false), ['mic-start']);
});

test('issue 2477: her voice and the music are two switches for the AI; the person\'s button is both, and counts again once it is pressed', () => {
  const log = [], part = name => ({ setMuted: on => log.push(`${name} ${on ? 'off' : 'on'}`) });
  const out = createSoundOut({ window: {}, makeMusic: () => part('music'), makeCheer: () => part('cheer') });
  out.setMuted(false); out.turn('coach', false); assert.deepEqual([out.heard('coach'), out.heard('music')], [false, true]);
  out.turn('coach', true); out.turn('music', false); assert.deepEqual([out.heard('coach'), out.heard('music')], [true, false]); assert.deepEqual(log.slice(-2), ['music off', 'cheer off']);
  out.setMuted(true); out.turn('music', true); assert.deepEqual([out.heard('coach'), out.heard('music')], [false, true], 'the person had it off, the AI has the music on');
  let press; const button = { addEventListener: (type, f) => { press = f; } }, kept = { value: false, set(on) { this.value = on; } };
  out.wish({ document: { hidden: false, addEventListener() {}, removeEventListener() {} }, button, store: kept, setInterval: null });
  press(); assert.deepEqual([kept.value, out.heard('coach'), out.heard('music')], [false, false, false], 'it showed on: pressed, both are off');
  press(); assert.deepEqual([kept.value, out.heard('coach'), out.heard('music')], [true, true, true]);
});

test('issue 2477: the iPhone app: one owner of the sound; the recording category only to listen, and nothing taken at the start', () => {
  const code = f => readFileSync(`ios/Yoga2/${f}`, 'utf8').replace(/\/\/.*$/gm, '');
  for (const f of readdirSync('ios/Yoga2').filter(f => f.endsWith('.swift') && f !== 'SoundSession.swift')) assert.doesNotMatch(code(f), /\.setCategory\(|\.setActive\(/, f);
  const owner = code('SoundSession.swift'), speech = code('SpeechBridge.swift');
  assert.equal(owner.split('.playAndRecord').length, 2); for (const set of owner.match(/setCategory\([^\n]+/g)) assert.match(set, /\.mixWithOthers/);
  assert.match(owner, /if want == \.record && call \{ return false \}/); assert.doesNotMatch(owner.slice(owner.indexOf('func begin(')), /setActive/);
  assert.match(speech, /guard !voiceProcessing, SoundSession\.shared\.use == \.record, microphoneAllowed/, 'echo cancelling opens the microphone: never only to speak');
  assert.match(readFileSync('ios/Yoga2.xcodeproj/project.pbxproj', 'utf8'), /SoundSession\.swift in Sources \*\/,/);
});
