// ChengYeh, 2026-12-31, on the iPhone: 「App 好像切一切之后，突然就会没有声音了…断了一次之后，它就一直断着」. The page's clock said 'running' and gave no sound, and only
// a stopped one was ever started again; the app's own voice trusted an engine and a session that an interruption had taken away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupSoundUnlock } from '../src/devices/sound-out/music.js';
import { createFloor } from '../src/devices/sound-out/floor.js';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { createSoundSession } from '../src/devices/platform/sound-session.js';

/** A phone whose clocks can go deaf: state 'running', time standing still. */
function phone(t, { app = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0, hers = false; const made = [], log = [], w = new EventTarget();
  class AC {
    constructor() { this.state = 'running'; this.base = 0; this.since = now; this.dead = false; this.destination = {}; this.started = []; this.asked = []; made.push(this); }
    get currentTime() { return this.dead || this.state !== 'running' ? this.base : this.base + (now - this.since) / 1000; }
    set(state) { this.base = this.currentTime; this.since = now; this.state = state; this.onstatechange?.(); }
    die() { this.base = this.currentTime; this.dead = true; }
    suspend() { this.asked.push('suspend'); this.set('suspended'); return Promise.resolve(); }
    resume() { this.asked.push('resume'); if (this.state !== 'running') { this.dead = false; this.set('running'); } return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start: (_, at) => this.started.push(at ?? 0), stop() {} }; } decodeAudioData() { return Promise.resolve({ duration: 60 }); }
  }
  Object.assign(w, { AudioContext: AC, performance: { now: () => now }, fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }), document: { hidden: false, addEventListener() {}, removeEventListener() {} } });
  if (app) w.webkit = { messageHandlers: { yoga2Speech: { postMessage() {} } } };
  const floor = createFloor({ now: () => now, talking: () => hers }), sound = setupSoundUnlock({ window: w, floor, load: w.fetch, onRuntime: (type, d) => log.push(`${d.phase}:${d.code ?? ''}`) });
  const go = async (ms, { looks = true } = {}) => { for (let i = 0; i < ms; i += 50) { now += 50; if (looks && now % 3000 === 0) sound.look(true); t.mock.timers.tick(50); await Promise.resolve(); await Promise.resolve(); } };
  return { w, made, log, floor, sound, go, away: ms => { sound.look(false); now += ms; }, talk: on => { hers = on; } };
}

test('issue 3004: silent after going between apps: a clock that says it runs and stands still is left for a new one, and the soundtrack goes on at the show\'s time', async t => {
  const p = phone(t); p.sound.unlock(); let at = 1; p.sound.play('a.mp3', { at: () => at }); await p.go(6000); assert.equal(p.made.length, 1, 'a clock that goes on is left alone'); assert.equal(p.sound.deaf, null);
  p.away(60000); p.made[0].die(); p.sound.look(true); at = 30; await p.go(2500);
  assert.ok(p.log.includes('deaf:still'), p.log.join(' ')); assert.equal(p.made.length, 2); assert.equal(p.made[0].state, 'closed'); assert.deepEqual(p.made[1].started, [30]); assert.equal(p.sound.last.state, 'playing');
  await p.go(12000); assert.equal(p.made.length, 2, 'once: the new one goes on'); assert.equal(p.sound.deaf, null);
  p.made[1].die(); at = 50; await p.go(8000); assert.equal(p.made.length, 3, 'and again the next time it happens'); assert.equal(p.sound.last.state, 'playing'); p.sound.stop();
});
test('issue 3004: minutes in the background, the clock standing still meanwhile, are no sign of a deaf one', async t => {
  const p = phone(t); p.sound.unlock(); p.sound.play('a.mp3', { at: () => 1 }); await p.go(3000);
  for (let i = 0; i < 5; i++) { p.made[0].set('interrupted'); p.away(120000); p.made[0].set('running'); p.sound.look(true); await p.go(4000); }
  assert.equal(p.sound.deaf, null); assert.equal(p.made.length, 1); p.sound.stop();
});
test('issue 3004: the 3D\'s memory was taken: the page\'s sound went with it, whatever its clock says; brought back when she has finished, and with nothing playing not before the next music', async t => {
  const p = phone(t); p.sound.unlock(); let at = 2; const show = p.sound.play('a.mp3', { at: () => at }); await p.go(500);
  p.talk(true); at = 9; p.sound.doubt('3d'); await p.go(3000); assert.equal(p.made.length, 1, 'she is speaking'); p.talk(false); at = 14; await p.go(1000); assert.equal(p.made.length, 2); assert.deepEqual(p.made[1].started, [14]);
  show.removeAttribute('src'); p.sound.stop(); p.sound.doubt('3d'); await p.go(6000); assert.equal(p.made.length, 2, 'nothing wants music: left alone');
  p.sound.play('b.mp3', { at: () => 0 }); await p.go(1500); assert.equal(p.made.length, 3); assert.deepEqual([p.made[1].started, p.made[2].started], [[14], [0]], 'never into the deaf one'); p.sound.stop();
});
test('issue 3004: in a browser, where a new clock takes a tap, the same one is stopped and started', async t => {
  const p = phone(t, { app: false }); p.sound.unlock(); let at = 1; p.sound.play('a.mp3', { at: () => at }); await p.go(3000); p.made[0].die(); at = 20; await p.go(8000);
  assert.equal(p.made.length, 1); assert.deepEqual(p.made[0].asked.slice(0, 3).filter(a => a === 'suspend'), ['suspend']); assert.equal(p.made[0].dead, false); assert.equal(p.sound.deaf, null); assert.equal(p.sound.last.state, 'playing'); p.sound.stop();
});
test('issue 3004: the 聲音 button off: nobody looks, and nothing is started; the looks come from the button\'s own check', () => {
  const looks = [], music = { setMuted() {}, look: front => looks.push(front), doubt: why => looks.push(why) }, out = createSoundOut({ window: {}, makeMusic: () => music, makeCheer: () => ({ setMuted() {} }) });
  const store = { value: true, set(on) { this.value = on; } }, wish = out.wish({ document: { hidden: false, addEventListener() {}, removeEventListener() {} }, button: null, store, setInterval: null });
  assert.deepEqual(looks, [true]); store.value = false; wish.check(); assert.deepEqual(looks, [true]); out.lost('3d'); assert.deepEqual(looks, [true, '3d']);
});
test('issue 3004: the phone\'s sound service began anew: the app says so, and the page\'s clock is not believed', () => {
  const w = Object.assign(new EventTarget(), { webkit: { messageHandlers: { yoga2Speech: { postMessage() {} } } } }), heard = [], s = createSoundSession({ window: w }), off = s.onReset(() => heard.push('reset'));
  w.dispatchEvent(new Event('app-sound-reset')); assert.deepEqual(heard, ['reset']); off(); w.dispatchEvent(new Event('app-sound-reset')); assert.equal(heard.length, 1);
  const app = readFileSync('src/app.js', 'utf8'); assert.match(app, /soundSession\.onReset\(\(\)=>soundOut\.lost\('reset'\)\)/); assert.match(app.slice(app.indexOf('lost: () => {'), app.indexOf('restored: () => {')), /soundOut\.lost\('3d'\)/);
});

// The app's own half cannot run here (docs/BUILD-TEST.md 「改了原生程式，要在真的裝置上試的」): its text is read.
const code = f => readFileSync(`ios/Yoga2/${f}`, 'utf8').replace(/^\s*\/\/.*$/gm, ''), body = (s, f) => s.slice(s.indexOf(f)).split('\n    }')[0];
test('issue 3004: the iPhone app: an interruption takes the session away whatever was wanted, and what is wanted is taken again before she speaks or listens', () => {
  const owner = code('SoundSession.swift'), speech = code('SpeechBridge.swift');
  assert.match(owner, /if self\.taken \{ self\.active = false \}/); assert.match(body(owner, 'func letGo()'), /use = \.none; active = false/);
  assert.match(owner, /do \{ try session\.setActive\(true\); active = true \} catch \{ active = false \}/, 'a refusal is not taken for a yes');
  assert.match(body(speech, 'private func listenNow()'), /use == \.record && SoundSession\.shared\.active \{ return true \}/);
  assert.match(body(speech, 'private func speakNext()'), /use == \.none \|\| !SoundSession\.shared\.active \{[\s\S]*guard turn == speakGeneration else \{ return \}/);
  assert.match(owner, /else if ticked && taken \{ clear \+= 1; if clear >= 2/, 'an end never told, also while she speaks');
});
test('issue 3004: the iPhone app: after an interruption, or a sound service that began anew, everything is made anew; coming to the front counts as the end', () => {
  const speech = code('SpeechBridge.swift'), back = body(speech, 'private func comeBack(');
  assert.match(back, /renewEngine\(\)[\s\S]*queue\.insert[\s\S]*speakNext\(\)/); assert.ok(back.indexOf('let cut') < back.indexOf('speakingID = nil')); assert.match(back, /if listening \{ finish\(final: true\) \}/);
  assert.match(speech, /didBecomeActiveNotification[\s\S]{0,160}if let self, self\.interrupted \{ self\.comeBack/); assert.match(speech, /func soundReset\(\) \{ synthesizer = AVSpeechSynthesizer\(\); comeBack/);
  assert.match(code('PracticeView.swift'), /SoundSession\.shared\.onReset = [^\n]*soundReset\(\)/); assert.match(body(speech, 'private func soundCheck('), /silentID == id \{ self\.renewEngine\(\); return self\.speechFailed\(id\) \}/, 'once more, not for ever');
});
