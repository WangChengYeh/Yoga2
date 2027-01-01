// Everywhere but in a yoga lesson the microphone is shut, and one press of the button at the bottom has it open for one sentence (devices/mic/tap.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPressToTalk, micNeeded, mouthWanted } from '../src/devices/mic/index.js';
import { setupDefaultMedia } from '../src/flow/default-media.js';
import { setupTalkButton } from '../src/devices/bars/talk-button.js';
import { harness } from './helpers/voice-panel.js';

test('issue 2477: in a lesson the microphone is open all the time; elsewhere the mouth in sight has it listen, and with none a press opens it', () => {
  const out = o => micNeeded({ lesson: false, ...o }); assert.deepEqual([micNeeded(), out(), out({ pressed: true }), out({ seen: true }), out({ moving: true }), out({ half: true })], [true, false, true, true, false, true]);
  assert.deepEqual([out({ silent: true, seen: true }), out({ silent: true, seen: true, moving: true }), out({ silent: true, pressed: true })], [false, true, true], 'an iPhone with a song on (issue 609)');
  assert.deepEqual([mouthWanted({ listening: true }), mouthWanted(), mouthWanted({ lesson: false }), mouthWanted({ lesson: false, wished: true })], [true, false, false, true]);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /handsFree=\(\)=>!playMode\?\.active\(\)&&\(!levels\|\|\['to-mat','lesson'\]\.includes\(levels\.state\.phase\)\|\|levels\.state\.phase==='map'&&!levels\.inLevel\(\)\)/); assert.match(app, /micNeeded\(\{lesson:handsFree\(\),pressed:press\.listening,half:press\.half,/);
});
test('issue 2477: one press, one sentence; nothing said for 8 s, pressed again, refused, never open, a call, or the place left: it is over', () => {
  let t = 0; const at = { place: true, free: true, busy: false }, log = [], p = createPressToTalk({ place: () => at.place, free: () => at.free, busy: () => at.busy, begin: () => { log.push('begin'); p.heard(true); }, nothing: () => { log.push('nothing'); p.heard(false); }, now: () => t });
  const goes = (what, o) => { Object.assign(at, { place: true, free: true }); log.length = 0; assert.equal(p.press(), true); what?.(); let ms = 0; while (p.listening && ms < 60000) { t += 100; ms += 100; p.tick(o); } assert.deepEqual(log, ['begin', 'nothing']); return ms; };
  const near = (ms, want) => assert.ok(ms >= want && ms <= want + 300, `${ms}, not ${want}`); near(goes(null, { open: true }), 8000); near(goes(() => p.press(), {}), 0); near(goes(null, { refused: true }), 100); near(goes(null, {}), 12000); near(goes(() => { at.free = false; }, { open: true }), 100); near(goes(() => { at.place = false; }, { open: true }), 100);
  assert.equal(p.press(), false, 'a lesson has no button'); assert.equal(p.state, ''); Object.assign(at, { place: true, free: true }); p.press(); for (let i = 0; i < 300; i++) { t += 100; p.words(); p.tick({ open: true }); } assert.equal(p.listening, true, 'who goes on talking is not cut off');
  p.said(); assert.deepEqual([p.listening, p.answering, p.half, p.state], [false, true, false, 'off']); at.busy = true; assert.equal(p.state, 'busy'); assert.equal(p.press(), false, 'she is thinking'); p.heard(false); assert.equal(p.answering, false);
  at.busy = false; p.words(); p.heard(true); assert.deepEqual([p.half, p.state, p.answering], [true, 'listening', false], 'begun by the mouth'); t += 4100; assert.equal(p.half, false, 'no word since: let go');
});

// The real conversation and the real recogniser's reader, with the mouth still in front of an open camera.
function room({ outside = null, moving = false } = {}) {
  let t = 0; const face = { moving }; const log = [], at = { place: true };
  const press = createPressToTalk({ place: () => at.place, begin: () => h.panel.listenNow(), nothing: () => h.panel.heardNothing(), now: () => t });
  const hearing = { on: false, started() { if (this.on) return; this.on = true; log.push('stops'); press.heard(true); }, ended() { if (!this.on) return; this.on = false; log.push('goes on'); press.heard(false); } };
  const h = harness(null, () => null, () => null, () => {}, { press, hearing, outside: () => outside, mouthOpen: () => face.moving, mouthSeen: () => true });
  const open = () => h.panel.enableListening(), shut = () => h.panel.disableListening(), rec = () => h.recognitions.at(-1), all = [];
  return { h, log, press, face, open, shut, says(text, final = true, confidence = .9) { const r = Object.assign([{ transcript: text, confidence }], { isFinal: final }); if (all.length && !all.at(-1).isFinal) all.pop(); all.push(r); rec().onresult({ resultIndex: all.length - 1, results: all }); }, over() { const u = h.spoken.at(-1); u?.onstart?.(); u?.onend?.(); } };
}
test('issue 2477: pressed, everything stands still at once; the sentence over, the microphone is done with before she answers; after the answer all goes on', () => {
  const r = room(); try { assert.equal(r.press.press(), true); r.open(); assert.deepEqual(r.log, ['stops']); r.says('大樹式怎麼', false); assert.equal(r.press.listening, true); r.says('大樹式怎麼做', true, .2);
    assert.match(r.h.element('voice-transcript').textContent, /大樹式/, 'the mouth is still, the recogniser unsure: it counts all the same'); assert.equal(r.press.listening, false); r.shut(); assert.deepEqual(r.log, ['stops'], 'the answer is not cut'); r.over(); assert.deepEqual(r.log, ['stops', 'goes on']);
  } finally { r.h.close(); }
});
test('issue 2477: a mouth in sight is enough: a still one is not heard, a moving one is; where the recogniser ends no sentence it is over 1.5 s after its last word', async () => {
  const r = room(); try { r.open(); r.says('暫停'); assert.deepEqual(r.log, [], 'somebody else'); r.face.moving = true; r.says('大樹式', false); r.says('大樹式怎麼做', false); assert.deepEqual([r.log.join(), r.press.half], ['stops', true]); r.face.moving = false;
    await new Promise(f => setTimeout(f, 1600)); assert.match(r.h.element('voice-transcript').textContent, /大樹式/); assert.equal(r.press.answering, true); r.shut(); r.over(); assert.deepEqual(r.log, ['stops', 'goes on']);
  } finally { r.h.close(); }
});
test('issue 2477: a cough is no sentence, a second press lets all go on, and what she was saying is said again', async () => {
  const r = room(); try { r.h.panel.notice('你看，前面就是海邊。'); const first = r.h.spoken.length; r.h.spoken.at(-1).onstart?.(); r.press.press(); r.open(); r.says('嗯'); assert.equal(r.press.listening, true); assert.deepEqual(r.log, ['stops']);
    r.press.press(); r.shut(); assert.deepEqual(r.log, ['stops', 'goes on']); await new Promise(f => setTimeout(f, 700)); assert.ok(r.h.spoken.length > first, 'again'); assert.match(r.h.spoken.at(-1).text, /海邊/);
  } finally { r.h.close(); }
});
test('issue 2477: the button works with the microphone off, for this once; not agreed to yet it is asked for first; in a lesson the top button is the switch it was', () => {
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { dataset: {}, on: {}, setAttribute() {}, addEventListener(type, fn) { this.on[type] = fn; } }); return nodes.get(id); }, store = value => ({ value, decided: true, set(v) { this.value = v; } });
  const at = { place: true }, press = createPressToTalk({ place: () => at.place }), mic = { active: false, phase: 'off' }, wish = store(false), asks = { camera: store(false), mic: store(false) }, known = { camera: store(true), mic: store(true) }; let card = null;
  const c = setupDefaultMedia({ document: { hidden: false, getElementById: node, addEventListener() {} }, camera: { mediaStatus: { phase: 'idle', open: false } }, press, asks, known, askPerson: { ask: q => { card = q; } }, need: () => ({ camera: false, mic: micNeeded({ lesson: !at.place, pressed: press.listening }) }), wishStore: store(false), micStore: wish, micOwn: store(true), setInterval: () => null,
    voice: { get mediaStatus() { return mic; }, enableListening() { mic.active = true; mic.phase = 'listening'; }, disableListening() { mic.active = false; mic.phase = 'off'; } } });
  c.pressTalk(); assert.deepEqual([mic.active, wish.value], [true, false]); press.said(); c.check(); assert.deepEqual([mic.active, wish.value, c.hears], [false, false, false]);
  asks.mic.set(true); c.pressTalk(); assert.deepEqual([mic.active, card.title], [false, '打開麥克風？']); card.does(); assert.deepEqual([mic.active, wish.value, asks.mic.value], [true, true, false]); c.pressTalk(); assert.equal(mic.active, false, 'pressed again');
  at.place = false; c.check(); assert.equal(mic.active, true, 'a lesson begins: open'); node('mic-toggle').on.click({}); assert.deepEqual([mic.active, wish.value], [false, false]); c.dispose();
});
test('issue 2477: the button stands over the card that is open, lower with none; the page knows which way of listening holds; the song\'s words are above it', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }), cards = new Map([['talk-button', { hidden: true, style: {}, dataset: {}, set: {}, setAttribute(k, v) { this.set[k] = v; }, addEventListener() {}, offsetParent: { getBoundingClientRect: () => rect(0, 0, 375, 667) }, getBoundingClientRect: () => rect(157, 590, 60, 60) }]]);
  const document = { documentElement: { dataset: {} }, getElementById: id => cards.get(id) || null }, press = { place: true, state: 'off' }; let t = 0; const b = setupTalkButton({ document, press, now: () => t += 1000 }), button = cards.get('talk-button'), look = () => { b.look(); return [button.hidden, button.style.bottom, document.documentElement.dataset.talk]; };
  assert.deepEqual(look(), [false, '', 'press']); cards.set('show-choices', { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => rect(12, 328, 351, 320) }); assert.deepEqual([look()[1], button.style.left], ['339px', '333px'], 'a high card: at its right end, clear of her');
  cards.get('show-choices').getBoundingClientRect = () => rect(12, 520, 351, 130); assert.deepEqual([look()[1], button.style.left], ['147px', ''], 'a low one: over it, in the middle');
  cards.get('show-choices').getBoundingClientRect = () => rect(190, 140, 180, 500); assert.deepEqual([look()[1], button.style.left], ['', '160px'], 'beside it, on a phone on its side'); press.state = 'listening'; look(); assert.match(button.set['aria-label'], /請說/); Object.assign(press, { state: '', place: false }); assert.deepEqual(look(), [true, '', undefined]);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'); assert.match(css, /html\[data-talk=press\] \.studio #mic-toggle\{display:none!important\}/); assert.match(css, /html\[data-mv\] body\.practice-fullscreen \.studio \.show-caption\{[^}]*bottom:calc\(var\(--talk-low\) \+ var\(--talk\) \+ 14px\)/); assert.match(css, /:root\{--talk:80px/); assert.match(css, /max-height:480px\)\{:root\{--talk:64px/);
});
