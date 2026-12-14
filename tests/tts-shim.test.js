import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// The apps' speechSynthesis (android/app/src/main/assets/tts-shim.js, also packed into the iPhone app).
function load() {
  const sent = [];
  const window = { Yoga2TtsNative: { voices: () => '[]', speak: (id, text) => sent.push(['speak', id, text]), cancel: () => sent.push(['cancel']) } };
  vm.runInNewContext(readFileSync(new URL('../android/app/src/main/assets/tts-shim.js', import.meta.url), 'utf8'), { window, setTimeout, Object, Map, JSON, String, Number, Boolean });
  return { window, sent, synthesis: window.speechSynthesis, Utterance: window.SpeechSynthesisUtterance };
}
const tick = () => new Promise(r => setTimeout(r, 5));

test('cancel ends the sentence being said with interrupted and the waiting ones with canceled (iPhone self-test 2026-12-14)', async () => {
  const { synthesis, Utterance, sent } = load();
  const said = new Utterance('你好'), waiting = new Utterance('第二句'), got = [];
  said.onerror = e => got.push(['said', e.error]); waiting.onerror = e => got.push(['waiting', e.error]);
  synthesis.speak(said); synthesis.speak(waiting);
  assert.equal(synthesis.speaking, true);
  synthesis.cancel();
  assert.equal(synthesis.speaking, false);
  assert.deepEqual(sent.at(-1), ['cancel']);
  await tick();
  assert.deepEqual(got, [['said', 'interrupted'], ['waiting', 'canceled']]);
});

test('a sentence whose handlers were taken off before cancel hears nothing', async () => {
  const { synthesis, Utterance } = load();
  const u = new Utterance('你好'); let heard = 0;
  u.onerror = () => heard++; synthesis.speak(u); u.onerror = null;
  synthesis.cancel(); await tick();
  assert.equal(heard, 0);
});

test('the app\'s late end for a cancelled sentence is ignored', async () => {
  const { window, synthesis, Utterance } = load();
  const u = new Utterance('你好'), got = [];
  u.onend = () => got.push('end'); u.onerror = e => got.push(e.error);
  synthesis.speak(u); synthesis.cancel(); await tick();
  window.__yoga2Tts.receive({ type: 'end', id: 'u1' });
  assert.deepEqual(got, ['interrupted']);
});

test('start then end reach the sentence', () => {
  const { window, synthesis, Utterance } = load();
  const u = new Utterance('你好'), got = [];
  u.onstart = () => got.push('start'); u.onend = () => got.push('end');
  synthesis.speak(u);
  window.__yoga2Tts.receive({ type: 'start', id: 'u1' }); assert.equal(synthesis.speaking, true);
  window.__yoga2Tts.receive({ type: 'end', id: 'u1' }); assert.equal(synthesis.speaking, false);
  assert.deepEqual(got, ['start', 'end']);
});
