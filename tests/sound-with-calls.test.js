// Yoga sounds together with other apps and never cuts a call; the microphone is a call's first, then the AI's that is let in, then Yoga's own
// (ChengYeh, 2026-12-26). The page's rules are run; the iPhone's one owner of the sound is read in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createSoundSession, createCallTold, CALL_SAYS } from '../src/devices/platform/sound-session.js';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { setupSoundUnlock } from '../src/devices/sound-out/music.js';
import { mediaActions, MIC_KEY } from '../src/devices/platform/media-wish.js';
import { page, settle } from './helpers/remote-page.js';

const app = (more = {}) => { const w = new EventTarget(), sent = []; Object.assign(w, { sent, navigator: { audioSession: { type: 'auto' } }, webkit: { messageHandlers: { yoga2Speech: { postMessage: m => sent.push(m.cmd) } } } }, more); return w; };
const says = (w, on) => w.dispatchEvent(Object.assign(new Event('app-call'), { detail: { on } }));

test('issue 2477: in the app the page mixes and learns of a call; a web page mixes too, but cannot know of a call', () => {
  const w = app(), heard = [], s = createSoundSession({ window: w }); s.on(on => heard.push(on));
  assert.equal(w.navigator.audioSession.type, 'ambient'); assert.deepEqual(w.sent, ['look']); assert.equal(s.call, false);
  says(w, true); says(w, true); assert.equal(s.call, true); says(w, false); assert.deepEqual(heard, [true, false]);
  s.microphoneOff(); assert.deepEqual(w.sent, ['look', 'off']);
  const web = app({ webkit: undefined }); assert.equal(createSoundSession({ window: web }).call, false); assert.equal(web.navigator.audioSession.type, 'ambient');
  s.listens(true); assert.equal(w.navigator.audioSession.type, 'ambient', 'in the app the microphone is not the page\'s');
});

// ChengYeh, 2027-01-01, the web page on the iPhone, with Claude's voice on: 「我刚刚在试的时候就发现，Cloud 的 AI 语音进去的时候就被 mute 掉啦」, 「有一点像是混音的模式啊」, and how it is used:
// 「手机 App 的麦克风是关的，然后是由那个 Cloud 的麦克风进来」. As WebKit does it (MediaSessionManagerCocoa::updateSessionState, MediaDevices::getUserMedia): a page left to itself
// that plays an <audio>, or opens the microphone, takes the phone's sound alone; 'ambient' mixes, and no microphone opens under it.
const iPhone = () => { let type = 'auto'; const p = { other: true /* the other app's voice goes on */, types: [], plays() { if (type !== 'ambient') p.other = false; }, navigator: { audioSession: { get type() { return type; }, set type(t) { type = t; p.types.push(t); } } } }; return p; };
const firstTap = async (p, mixes) => {
  const on = new Map(), w = { navigator: p.navigator, addEventListener() {}, Audio: class { setAttribute() {} pause() {} play() { p.plays(); return Promise.resolve(); } }, SpeechSynthesisUtterance: class {}, speechSynthesis: { speak() {} }, document: { addEventListener: (e, f) => on.set(e, f), removeEventListener() {} } };
  if (mixes) createSoundSession({ window: w }); setupSoundUnlock({ window: w }); on.get('touchend')(); await settle(); return p.other;
};
test('issue 3031: the web page on an iPhone: the first tap, which plays an empty sound, does not stop the voice of another app', async () => {
  assert.equal(await firstTap(iPhone(), false), false, 'what it was: the page left to itself stops it'); assert.equal(await firstTap(iPhone(), true), true);
});
test('issue 3031: the web page on an iPhone, an AI let in and its own microphone off: it only plays, mixed; not as the switch goes on, not in a lesson, not back in front, not loaded anew', async () => {
  const kept = new Map([['yoga2.media.wish.v1', 'on'], [MIC_KEY, 'on']]), native = { wifi: false, cloud: false }, here = new Map(), visit = { getItem: k => here.get(k) ?? null, setItem: (k, v) => here.set(k, String(v)), removeItem: k => here.delete(k) };
  const phone = iPhone(), p = page({ kept, native, visit, navigator: phone.navigator }), type = () => phone.navigator.audioSession.type; await settle();
  assert.deepEqual([p.mic.active, p.mic.openedAs, type()], [true, 'auto', 'auto'], 'the person\'s own microphone: it can open');
  const box = p.node('remote-toggle'); box.checked = true; native.asked = what => { if (what === 'on') native.wifi = true; }; const turning = box.on.change(); p.node('ai-consent-yes').onclick(); await turning; await settle();
  const mixes = (q, when, said = phone) => { assert.deepEqual([q.mic.active, said.navigator.audioSession.type], [false, 'ambient'], when); said.plays(); assert.equal(said.other, true, when); };
  phone.types.length = 0; mixes(p, 'the switch is on'); for (let i = 0; i < 3; i++) p.media.check(); p.media.start(); mixes(p, 'a lesson, back in front'); assert.deepEqual(phone.types, [], 'not even for a moment');
  // The camera is no microphone: it may be agreed to, and the page still mixes.
  p.press('camera-toggle'); p.answer(true); assert.equal(p.cam.open, true); mixes(p, 'the camera open');
  p.press('camera-toggle'); const again = iPhone(), q = page({ kept, native, visit, navigator: again.navigator }); await settle(); q.media.check(); mixes(q, 'loaded anew', again); assert.deepEqual(again.types, ['ambient'], 'nor at its start');
  // Only the person's own press and 「同意」 open it, and its button gives the sound back.
  q.press('camera-toggle'); q.press('mic-toggle'); mixes(q, 'the card is up', again); assert.match(q.node('ask-person-words').textContent, /別的 App 的語音（例如 Claude）會停下來/, 'said before it opens'); q.answer(true); assert.deepEqual([q.mic.active, q.mic.openedAs], [true, 'auto']); q.press('mic-toggle'); assert.deepEqual([q.mic.active, again.navigator.audioSession.type], [false, 'ambient']);
});
test('issue 3031: the web page on an iPhone: refused, or with no camera to see the mouth, the microphone never opens and the page mixes; held back for a show\'s music it is still the person\'s', async () => {
  const phone = iPhone(), type = () => phone.navigator.audioSession.type, p = page({ kept: new Map([['yoga2.media.wish.v1', 'on'], [MIC_KEY, 'on']]), native: { wifi: false, cloud: false }, visit: null, navigator: phone.navigator }); await settle();
  p.media.holdMic(true); p.mic.active = false; p.media.check(); assert.equal(type(), 'auto'); p.media.holdMic(false); assert.equal(p.mic.active, true);
  Object.assign(p.cam, { open: false, phase: 'error', error: 'NotFoundError' }); p.media.check(); assert.deepEqual([p.mic.active, type()], [false, 'ambient']);
  Object.assign(p.cam, { open: true, phase: 'active', error: null }); p.media.check(); assert.deepEqual([p.mic.active, type()], [true, 'auto']); Object.assign(p.mic, { active: false, phase: 'error', denied: true }); p.media.refresh(); assert.equal(type(), 'ambient');
  assert.match(readFileSync('src/app.js', 'utf8'), /micOn:on=>soundSession\.listens\(on\)/);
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

test('issue 2150: why she does not listen is said once in each call, also when the call or the music was on before 「開始帶練」; a call that is over is not told of any more', () => {
  let call = true, wants = false; const said = [], back = [], told = createCallTold({ call: () => call, wants: () => wants, say: text => { said.push(text); return { drop: () => back.push(text) }; } });
  told.look(); assert.deepEqual(said, [], 'nobody asked to be heard yet');
  wants = true; told.look(); told.look(); told.look(); assert.deepEqual(said, [CALL_SAYS], '開始帶練: once, not at every look');
  told.look(true); assert.equal(said.length, 2, 'the microphone pressed: told again');
  call = false; back.length = 0; told.look(); assert.deepEqual(back, [CALL_SAYS], 'over: taken back');
  // Answered with the page hidden (wants: the person is here), and over before it is back in front.
  wants = false; call = true; told.look(); call = false; told.look(); wants = true; told.look(); assert.equal(said.length, 2);
  const app = readFileSync('src/app.js', 'utf8'); assert.match(app, /checked:\(\)=>callTold\.look\(\)/); assert.match(app, /wants:\(\)=>Boolean\(defaultMedia\?\.micWish\)&&!document\.hidden/);
  assert.match(readFileSync('src/flow/default-media.js', 'utf8'), /refresh\(\);checked\(\);/, 'looked at with every check of the wish');
});

test('issue 2150: the iPhone app: the microphone given back while she is quiet does not make her say her last sentence once more', () => {
  const speech = readFileSync('ios/Yoga2/SpeechBridge.swift', 'utf8').replace(/\/\/.*$/gm, ''), off = speech.slice(speech.indexOf('func microphoneOff()')).split('\n    }')[0];
  // `saying` is set with speakingID and stays when the sentence is over: speakingID alone says whether she is in one, and is asked before it is cleared.
  assert.match(off, /let cut = speakingID == nil \? nil : saying/); assert.ok(off.indexOf('let cut') < off.indexOf('speakingID = nil'));
  for (const f of ['finishSpeaking', 'speechFailed']) assert.match(speech.slice(speech.indexOf(`private func ${f}(`)).split('\n    }')[0], /speakingID = nil/, f);
});

test('issue 2150: the iPhone app: the microphone turned off in the middle of her sentence waits for its end; a call does not wait', () => {
  const speech = readFileSync('ios/Yoga2/SpeechBridge.swift', 'utf8').replace(/\/\/.*$/gm, ''), body = f => speech.slice(speech.indexOf(f)).split('\n    }')[0];
  assert.match(speech, /case "off": offAfterSentence\(\)/); assert.match(body('private func offAfterSentence()'), /finish\(final: false[\s\S]*if speakingID != nil && SoundSession\.shared\.use == \.record \{ offWaits = true \} else \{ microphoneOff\(\) \}/);
  for (const f of ['private func finishSpeaking(', 'private func speechFailed(', 'private func speech(_ body']) assert.match(body(f), /speakingID = nil[\s\S]*offIfWaiting\(\)/, f);
  assert.match(body('private func start(id'), /offWaits = false/, 'turned on again meanwhile'); assert.match(body('func microphoneOff()'), /offWaits = false/);
  assert.match(readFileSync('ios/Yoga2/PracticeView.swift', 'utf8'), /onCall = \{[^}]*if on \{ speech\?\.microphoneOff\(\) \}/);
});
