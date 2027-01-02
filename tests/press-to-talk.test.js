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
test('issue 2477: a tap has it on and a tap has it off, however long nobody talks; refused, never open, a call, or the place left: it is over', () => {
  let t = 0; const at = { place: true, free: true, busy: false }, log = [], p = createPressToTalk({ place: () => at.place, free: () => at.free, busy: () => at.busy, begin: () => { log.push('begin'); p.heard(true); }, nothing: () => { log.push('nothing'); p.heard(false); }, release: () => log.push('goes on'), now: () => t });
  const goes = (what, o) => { Object.assign(at, { place: true, free: true }); log.length = 0; assert.equal(p.press(), true); what?.(); let ms = 0; while (p.listening && ms < 60000) { t += 100; ms += 100; p.tick(o); } if (ms < 60000) assert.deepEqual(log, ['begin', 'nothing', 'goes on']); return ms; };
  const near = (ms, want) => assert.ok(ms >= want && ms <= want + 300, `${ms}, not ${want}`); near(goes(() => p.press(), { open: true }), 1000); near(goes(null, { refused: true }), 100); near(goes(null, {}), 12000); near(goes(() => { at.free = false; }, { open: true }), 100); near(goes(() => { at.place = false; }, { open: true }), 100);
  assert.equal(p.press(), false, 'a lesson has no button'); assert.equal(p.state, ''); near(goes(null, { open: true }), 60000); assert.equal(p.state, 'on', 'a minute with no word: it is on'); p.said(); p.heard(false); assert.deepEqual([p.listening, p.state], [true, 'on'], 'a sentence over: it is on');
  at.busy = true; assert.equal(p.press(), false); assert.deepEqual([p.listening, p.state], [true, 'busy'], 'off, and what was half said may still come in'); assert.equal(p.press(), false, 'it is open still'); assert.equal(p.state, 'on'); p.drop(); assert.equal(p.listening, false); log.length = 0; assert.equal(p.press(), true); assert.deepEqual(log, [], 'she is thinking: the next sentence waits for it'); p.drop();
  at.busy = false; p.words(); p.heard(true); assert.deepEqual([p.half, p.state, p.answering], [true, 'hears', false], 'begun by the mouth'); p.said(); assert.deepEqual([p.answering, p.half, p.state], [true, false, 'off']); p.heard(false); p.heard(true); t += 4100; assert.equal(p.half, false, 'no word since: let go');
});

// The real conversation and the real recogniser's reader, with the mouth still in front of an open camera.
function room({ outside = null, moving = false } = {}) {
  let t = 0; const face = { moving }; const log = [], at = { place: true };
  const press = createPressToTalk({ place: () => at.place, begin: () => h.panel.listenNow(), nothing: () => h.panel.heardNothing(), release: () => pause(false), hurry: () => h.panel.hurry(), now: () => t });
  let still = false; const pause = on => { if (still !== on) { still = on; log.push(on ? 'stops' : 'goes on'); } };
  const hearing = { on: false, started() { if (this.on) return; this.on = true; pause(true); press.heard(true); }, ended() { if (!this.on) return; this.on = false; if (!press.listening) pause(false); press.heard(false); } };
  const h = harness(null, () => null, () => null, () => {}, { press, hearing, outside: () => outside, mouthOpen: () => face.moving, mouthSeen: () => true });
  const open = () => h.panel.enableListening(), shut = () => h.panel.disableListening(), rec = () => h.recognitions.at(-1), all = [];
  return { h, log, at, press, face, later(ms) { t += ms; press.tick({ open: true }); }, open, shut, says(text, final = true, confidence = .9) { if (this.rec !== rec()) { all.length = 0; this.rec = rec(); } const r = Object.assign([{ transcript: text, confidence }], { isFinal: final }); if (all.length && !all.at(-1).isFinal) all.pop(); all.push(r); rec().onresult({ resultIndex: all.length - 1, results: all }); }, over() { const u = h.spoken.at(-1); u?.onstart?.(); u?.onend?.(); } };
}
test('issue 2477: on, everything stands still at once; the sentence over, it is on still; off and the answer said, all goes on', () => {
  const r = room(); try { assert.equal(r.press.press(), true); r.open(); assert.deepEqual(r.log, ['stops']); r.says('大樹式怎麼', false); assert.equal(r.press.listening, true); r.says('大樹式怎麼做', true, .2);
    assert.match(r.h.element('voice-transcript').textContent, /大樹式/, 'the mouth is still, the recogniser unsure: it counts all the same'); assert.equal(r.press.listening, true); r.press.press(); r.later(1100); assert.equal(r.press.listening, false); r.shut(); assert.deepEqual(r.log, ['stops'], 'the answer is not cut'); r.over(); assert.deepEqual(r.log, ['stops', 'goes on']);
  } finally { r.h.close(); }
});
test('issue 2477: a mouth in sight is enough: a still one is not heard, a moving one is; where the recogniser ends no sentence it is over 1.5 s after its last word', async () => {
  const r = room(); try { r.open(); r.says('暫停'); assert.deepEqual(r.log, [], 'somebody else'); r.face.moving = true; r.says('大樹式', false); r.says('大樹式怎麼做', false); assert.deepEqual([r.log.join(), r.press.half], ['stops', true]); r.face.moving = false;
    await new Promise(f => setTimeout(f, 1600)); assert.match(r.h.element('voice-transcript').textContent, /大樹式/); assert.equal(r.press.answering, true); r.shut(); r.over(); assert.deepEqual(r.log, ['stops', 'goes on']);
  } finally { r.h.close(); }
});
test('issue 2477: a cough is no sentence, a second press lets all go on, and what she was saying is said again', async () => {
  const r = room(); try { r.h.panel.notice('你看，前面就是海邊。'); const first = r.h.spoken.length; r.h.spoken.at(-1).onstart?.(); r.press.press(); r.open(); r.says('嗯'); assert.equal(r.press.listening, true); assert.deepEqual(r.log, ['stops']);
    r.press.press(); r.later(1100); r.shut(); assert.deepEqual(r.log, ['stops', 'goes on']); await new Promise(f => setTimeout(f, 700)); assert.ok(r.h.spoken.length > first, 'again'); assert.match(r.h.spoken.at(-1).text, /海邊/);
  } finally { r.h.close(); }
});
const asks = []; const ai = () => { asks.length = 0; return { listens: true, hears: words => new Promise(done => asks.push([words, done])), heard() {} }; }, soon = (ms = 5) => new Promise(f => setTimeout(f, ms));
test('issue 2477: one tap, and one sentence after the other is asked and answered; nothing goes on before it is off and the last answer is said', async () => {
  const r = room({ outside: ai() }); try { assert.equal(r.press.press(), true); r.open(); assert.equal(r.press.state, 'on'); r.says('這首歌叫什麼名字'); await soon(); assert.equal(r.press.listening, true); assert.equal(asks[0][0], '這首歌叫什麼名字');
    r.says('那是誰唱的呢'); r.says('你喜歡這首嗎'); await soon(); assert.equal(asks.length, 1, 'she thinks: they wait'); asks[0][1]('這首是霓虹心跳。'); await soon(); r.over(); await soon(); assert.match(asks[1][0], /^那是誰唱的呢.你喜歡這首嗎$/, 'after her answer, in order'); assert.deepEqual(r.log, ['stops']);
    asks[1][1](null); await soon(); r.over(); await soon(); r.later(60000); assert.deepEqual([r.log.join(), r.press.listening], ['stops', true], 'answered or not, however long it is quiet');
    r.says('你以前住在哪裡呢'); await soon(); asks[2][1]('從前有一隻橘貓住在海邊的小屋裡。'); await soon(); r.h.spoken.at(-1).onstart?.(); const spoken = r.h.spoken.length; r.says('一隻橘貓住在海邊', true); await soon(); assert.equal(asks.length, 3, 'her own voice'); r.says('牠的名字是什麼呢'); await soon(); assert.equal(asks[3][0], '牠的名字是什麼呢', 'said into her answer'); assert.equal(r.h.spoken.length, spoken);
    r.press.press(); r.later(1100); assert.equal(r.press.listening, false); r.shut(); assert.deepEqual(r.log, ['stops'], 'the last answer first'); asks[3][1]('好，你問。'); await soon(500); r.over(); await soon(); assert.deepEqual(r.log, ['stops', 'goes on']);
  } finally { r.h.close(); }
});
test('issue 2477: turned off in the middle of a sentence, it still counts; with nothing said, or the page gone, it all goes on', async () => {
  const r = room({ outside: ai() }); try { r.press.press(); r.open(); r.says('幫我換下一種', false); r.says('幫我換下一種顏色', false); r.press.press(); assert.deepEqual(r.log, ['stops']); await soon(800); assert.equal(asks[0]?.[0], '幫我換下一種顏色'); assert.equal(r.press.listening, false); r.shut(); asks[0][1]('好。'); await soon(); r.over(); await soon(); assert.deepEqual(r.log, ['stops', 'goes on']);
    r.press.press(); r.press.press(); r.later(500); assert.equal(r.press.listening, true, 'the recogniser is behind the voice'); r.later(600); assert.equal(r.press.listening, false); assert.deepEqual(r.log.slice(2), ['stops', 'goes on']); r.press.press(); r.press.drop(); assert.deepEqual([r.press.listening, r.log.length], [false, 6]);
  } finally { r.h.close(); }
});
test('issue 2477: the finger: short or long, a little off the button, with a click after it or none, it is one tap; a key is one too; a touch the phone took is none', () => {
  const on = {}; let log = []; const press = { place: true, state: 'off', drop() { log.push('drop'); } }, doc = { on: {}, hidden: false, documentElement: { dataset: {} }, addEventListener(t, f) { this.on[t] = f; }, getElementById: () => ({ dataset: {}, style: {}, setAttribute() {}, addEventListener(t, f) { on[t] = f; } }) };
  setupTalkButton({ document: doc, press, onPress: () => log.push('press') }); const down = (pointerId = 1) => on.pointerdown({ pointerId, button: 0 }), up = (t = 'pointerup', pointerId = 1) => on[t]({ pointerId }), did = (want, why) => { assert.deepEqual(log, want, why); log = []; };
  down(); did([]); up(); did(['press']); on.click(); did([], 'the same tap'); down(); up(); did(['press'], 'no click after a long one'); down(); up(); on.click(); did(['press']); on.click(); did(['press'], 'a key'); down(); down(2); up('pointerup', 2); did([], 'a second finger'); up('pointercancel'); up(); did([]); doc.hidden = true; doc.on.visibilitychange(); did(['drop']);
  assert.match(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), /\.talk-button\{[^}]*touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none/);
});
test('issue 2477: the button works with the microphone off, and leaves it so; not agreed to yet it is asked for first; in a lesson the top button is the switch it was', () => {
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { dataset: {}, on: {}, setAttribute() {}, addEventListener(type, fn) { this.on[type] = fn; } }); return nodes.get(id); }, store = value => ({ value, decided: true, set(v) { this.value = v; } });
  const at = { place: true }, press = createPressToTalk({ place: () => at.place }), mic = { active: false, phase: 'off' }, wish = store(false), asks = { camera: store(false), mic: store(false) }, known = { camera: store(true), mic: store(true) }; let card = null;
  const c = setupDefaultMedia({ document: { hidden: false, getElementById: node, addEventListener() {} }, camera: { mediaStatus: { phase: 'idle', open: false } }, press, asks, known, askPerson: { ask: q => { card = q; } }, need: () => ({ camera: false, mic: micNeeded({ lesson: !at.place, pressed: press.listening }) }), wishStore: store(false), micStore: wish, micOwn: store(true), setInterval: () => null,
    voice: { get mediaStatus() { return mic; }, enableListening() { mic.active = true; mic.phase = 'listening'; }, disableListening() { mic.active = false; mic.phase = 'off'; } } });
  c.pressTalk(); assert.deepEqual([mic.active, wish.value], [true, false]); press.said(); c.check(); assert.equal(mic.active, true, 'on'); const off = () => { c.pressTalk(); press.drop(); c.check(); }; off(); assert.deepEqual([mic.active, wish.value, c.hears], [false, false, false]);
  asks.mic.set(true); c.pressTalk(); assert.deepEqual([mic.active, card.title], [false, '打開麥克風？']); card.does(); assert.deepEqual([mic.active, wish.value, asks.mic.value], [true, true, false]); off(); assert.equal(mic.active, false, 'pressed again');
  at.place = false; c.check(); assert.equal(mic.active, true, 'a lesson begins: open'); node('mic-toggle').on.click({}); assert.deepEqual([mic.active, wish.value], [false, false]); c.dispose();
});
test('issue 2477: the button stands over the card that is open, lower with none; the page knows which way of listening holds; the song\'s words are above it', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }), cards = new Map([['talk-button', { hidden: true, style: {}, dataset: {}, set: {}, setAttribute(k, v) { this.set[k] = v; }, addEventListener() {}, offsetParent: { getBoundingClientRect: () => rect(0, 0, 375, 667) }, getBoundingClientRect: () => rect(157, 590, 60, 60) }]]);
  const document = { documentElement: { dataset: {} }, getElementById: id => cards.get(id) || null }, press = { place: true, state: 'off' }; let t = 0; const b = setupTalkButton({ document, press, now: () => t += 1000 }), button = cards.get('talk-button'), look = () => { b.look(); return [button.hidden, button.style.bottom, document.documentElement.dataset.talk]; };
  assert.deepEqual(look(), [false, '', 'press']); cards.set('show-choices', { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => rect(12, 328, 351, 320) }); assert.deepEqual([look()[1], button.style.left], ['339px', '333px'], 'a high card: at its right end, clear of her');
  cards.get('show-choices').getBoundingClientRect = () => rect(12, 447, 351, 208); assert.equal(look()[2] && button.style.left, '333px', 'the party on a long phone: .31 of the screen is high too');
  cards.get('show-choices').getBoundingClientRect = () => rect(12, 520, 351, 130); assert.deepEqual([look()[1], button.style.left], ['147px', ''], 'a low one: over it, in the middle');
  cards.get('show-choices').hidden = true; cards.set('level-panel', { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => rect(12, 597, 351, 58) }); cards.set('level-status', { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => rect(12, 559, 351, 38) }); assert.deepEqual([look()[1], button.style.left], ['108px', ''], '「過關！」 is a line over its panel: over that too');
  for (const id of ['level-panel', 'level-status']) cards.delete(id); cards.get('show-choices').hidden = false;
  cards.get('show-choices').getBoundingClientRect = () => rect(190, 140, 180, 500); assert.deepEqual([look()[1], button.style.left], ['', '160px'], 'beside it, on a phone on its side');
  cards.get('show-choices').getBoundingClientRect = () => rect(190, 120, 180, 520); assert.equal(look() && button.style.left, '160px', 'a long card, as in the Cosplay hall on a OnePlus on its side, is counted too');
  press.state = 'on'; look(); assert.match(button.set['aria-label'], /再點一下結束/); assert.equal(button.set['aria-pressed'], 'true'); assert.doesNotMatch(button.set['aria-label'], /\n/); Object.assign(press, { state: '', place: false }); assert.deepEqual(look(), [true, '', undefined]);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'); assert.match(css, /html\[data-talk=press\] \.studio #mic-toggle\{display:none!important\}/); assert.match(css, /html\[data-mv\] body\.practice-fullscreen \.studio \.show-caption\{[^}]*bottom:calc\(var\(--talk-low\) \+ var\(--talk\) \+ 14px\)/); assert.match(css, /:root\{--talk:80px/); assert.match(css, /max-height:480px\)\{:root\{--talk:64px/);
});

test('issue 2477: on the town\'s map the level panel, there for screen readers only, does not push the button onto a house\'s sign; where it stands there is style.css\'s to say; the coach\'s line still lifts it', () => {
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height }); let wide = 852, high = 393, me = rect(766, 311, 84, 84);
  const nodes = new Map([['talk-button', { hidden: true, style: {}, dataset: {}, setAttribute() {}, addEventListener() {}, offsetParent: { getBoundingClientRect: () => rect(0, 0, wide, high) }, getBoundingClientRect: () => me }], ...[['level-panel', rect(416, 64, 20, 12)], ['level-status', rect(414, 94, 24, 136)]].map(([id, r]) => [id, { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => r }])]);
  const root = { dataset: { levelPhase: 'map' } }, document = { documentElement: root, getElementById: id => nodes.get(id) || null }; let t = 0; const b = setupTalkButton({ document, press: { place: true, state: 'off' }, now: () => t += 1000 }), button = nodes.get('talk-button'), look = () => { b.look(); return [button.style.left, button.style.bottom, button.dataset.side]; };
  assert.deepEqual(look(), ['', '', 'right'], 'on its side: in the corner, and what it says stands to the left of it');
  [wide, high, me] = [393, 852, rect(154, 762, 84, 84)]; assert.deepEqual(look(), ['', '', ''], 'upright: in the middle');
  nodes.set('stage-hint', { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => rect(12, 780, 369, 60) }); assert.deepEqual(look(), ['', '72px', ''], 'over her line');
  nodes.delete('stage-hint'); root.dataset.levelPhase = 'result'; nodes.get('level-status').getBoundingClientRect = () => rect(12, 740, 369, 40); assert.deepEqual(look(), ['', '112px', ''], 'in a level the panel is seen, and counts');
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'); assert.match(css, /max-width:480px\)\{html\[data-level-phase=map\]\{--talk:64px\}\}/); assert.match(css, /max-height:480px\)\{html\[data-level-phase=map\] \.talk-button\{left:auto;right:/);
});

/** The real switches of the microphone, the real button and the real conversation. */
function whole() {
  let c = null, now = 0; const r = room(), nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { dataset: {}, on: {}, setAttribute() {}, addEventListener(type, fn) { this.on[type] = fn; } }); return nodes.get(id); }, store = value => ({ value, decided: true, set(v) { this.value = v; } });
  const wish = store(false), asks = { camera: store(false), mic: store(false) }, known = { camera: store(true), mic: store(true) }, timers = []; let card = null;
  c = setupDefaultMedia({ document: { hidden: false, getElementById: node, addEventListener() {} }, camera: { mediaStatus: { phase: 'idle', open: false } }, press: r.press, asks, known, askPerson: { ask: q => { card = q; } }, need: () => ({ camera: false, mic: micNeeded({ lesson: !r.at.place, pressed: r.press.listening }) }), wishStore: store(false), micStore: wish, micOwn: store(true), setInterval: f => { timers.push(f); return null; }, voice: r.h.panel });
  return { ...r, c, wish, asks, click: id => node(id).on.click({}), agree: () => card.does(), get open() { return r.h.panel.mediaStatus.active; }, /** The seconds that go by. */ wait() { now += 60000; for (const f of timers) f(); r.later(now); for (const f of timers) f(); }, close: () => { c.dispose(); r.h.close(); } };
}
const OFF = { 'the button at the top or in the panel': x => x.click('voice-toggle'), 'the top button': x => x.click('mic-toggle'), '「停止聆聽」, or an AI that turns it off': x => x.c.stopListening(), set_microphone: x => x.c.setMic(false), '「停止語音」': x => x.h.element('voice-stop').listeners.click(), 'an AI is let in': x => x.c.shutOut(), 'a lesson begins': x => { x.at.place = false; x.c.check(); }, 'the page is left, or a call': x => { x.press.drop(); x.c.check(); } };
test('issue 2477: every way to turn the microphone off turns the button off with it, at once, whatever was going on; nothing but a press has it on again', async () => {
  for (const [name, off] of Object.entries(OFF)) for (const half of ['', '大樹式怎麼', '大樹式怎麼做']) {
    const x = whole(); try {
      x.c.pressTalk(); assert.deepEqual([x.open, x.press.state, x.log.join()], [true, 'on', 'stops'], name); if (half) x.says(half, half.endsWith('做'));
      off(x); assert.deepEqual([x.open, x.press.listening, x.c.micWish, x.wish.value], [false, false, false, false], `${name} ${half}`); x.wait(); x.c.letGo(); x.c.start(); x.wait(); assert.deepEqual([x.open, x.press.listening], [false, false], `${name}: it stays off`);
      x.over(); await soon(); assert.equal(x.log.at(-1), 'goes on', `${name} ${half}: it does not stand for ever`); x.at.place = true; x.c.check(); x.wait(); assert.equal(x.open, false); x.c.pressTalk(); assert.deepEqual([x.open, x.press.state], [true, 'on'], `${name}: a press`);
    } finally { x.close(); }
  }
});
test('issue 2477: with an AI let in the button asks first, and is off again with the next; where nothing can listen it does not stay on', () => {
  const x = whole(); try { x.c.shutOut(); x.c.pressTalk(); assert.equal(x.open, false); x.agree(); assert.deepEqual([x.open, x.press.state], [true, 'on']); x.c.shutOut(); assert.deepEqual([x.open, x.press.listening], [false, false]); x.c.letGo(); x.c.check(); x.wait(); assert.equal(x.open, false, 'the AI is gone: it stays shut'); } finally { x.close(); }
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'); assert.match(app, /soundSession\.on\(call=>\{if\(call\)press\.drop\(\);/); assert.match(app, /refused: Boolean\(v\?\.denied \|\| v\?\.phase === 'unsupported'\)/);
});
test('issue 2477: in an app the button is not pressed again by coming back: left with it on, the microphone stays shut', () => {
  for (const place of [true, false]) { const r = room(); try { globalThis.window.__yoga2App = 'ios'; r.at.place = place; if (place) r.press.press(); r.open(); assert.equal(r.h.panel.mediaStatus.active, true); const turn = hidden => { globalThis.document.hidden = hidden; r.h.events.visibilitychange(); };
    turn(true); r.press.drop(); assert.equal(r.h.panel.mediaStatus.active, false); turn(false); assert.equal(r.h.panel.mediaStatus.active, !place, place ? 'the button' : 'a lesson: it listens again'); } finally { r.h.close(); } }
});
