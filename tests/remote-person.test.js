// 讓 AI 操作 (docs/REMOTE.md): what stays the person's own while the switch is on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupDefaultMedia } from '../src/flow/default-media.js';
import { mediaWishStore, MIC_KEY } from '../src/devices/platform/media-wish.js';
import { setupRemote } from '../src/flow/remote.js';
import { setupRemoteSwitch } from '../src/devices/platform/remote-switch.js';

const memory = () => { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) }; };
const page = () => { const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { hidden: true, textContent: '', dataset: {}, on: {}, setAttribute() {}, getAttribute() {}, addEventListener(t, f) { this.on[t] = f; }, click() { this.on.click?.({ isTrusted: false }); } }); return nodes.get(id); }; return { node, document: { hidden: false, body: { classList: { toggle() {} } }, getElementById: node, addEventListener() {} } }; };
const settle = () => new Promise(r => setTimeout(r, 5));

test('issue 2150: while another AI may operate the app, a lesson that begins turns no camera on; the person\'s own press does, and without the switch any lesson is the wish as before', () => {
  for (const [outside, press, opens] of [[false, 'lesson', true], [true, 'lesson', false], [true, 'made', false], [true, 'own', true]]) {
    const { node, document } = page(), kept = memory(), cam = { open: false, phase: 'idle' };
    const media = setupDefaultMedia({ outside: () => outside, document, wishStore: mediaWishStore(() => kept, undefined, false), micStore: mediaWishStore(() => kept, MIC_KEY), setInterval: () => null, camera: { mediaStatus: cam, async start() { cam.open = true; }, stop() {} }, voice: { mediaStatus: {}, enableListening() {}, disableListening() {} } });
    if (press === 'lesson') media.begun(); else node('stage-play').on.click({ isTrusted: press === 'own' });
    assert.equal(cam.open, opens, `${outside} ${press}`); media.dispose();
  }
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /setupDefaultMedia\(\{askPerson,need:[^\n]*outside:\(\)=>outsideIn,[\s\S]*onOpen: on => \{ outsideIn = on; \}/);
});

test('issue 2150: the app\'s own AI is told of with its talk since the switch went on, as REMOTE.md says of everything said', async () => {
  const { document } = page(), native = { on: false }, talk = [{ who: 'person', text: '以前說的' }], opened = [];
  const window = { webkit: { messageHandlers: { yoga2Remote: { postMessage: async m => (m.do.startsWith('cloud-') ? { offered: false } : { on: native.on }) } } }, addEventListener() {}, setInterval() {}, setTimeout: () => 0, clearTimeout }; document.defaultView = window; document.addEventListener = () => {};
  globalThis.localStorage ??= memory();
  const remote = setupRemote({ document, window, version: '1', state: { ready: true, time: 0 }, dispatch() {}, lessonPanel: {}, menu: { open: false, close() {} }, levels: () => null, playMode: () => null, voice: () => ({ localAI: { phase: 'ready', ready: true, says: '', talk: [...talk] } }), view() {}, draw: () => null, onOpen: on => opened.push(on) });
  await settle(); native.on = true; await remote.control.look(); await remote.control.look(); talk.push({ who: 'person', text: '打開以後說的' });
  const said = JSON.stringify((await remote.commands.call('get_context')).data); assert.match(said, /打開以後說的/); assert.doesNotMatch(said, /以前說的/); assert.equal(opened.at(-1), true);
});

test('issue 2150: the menu opened again covers the key; the line that says an AI is looking is over the open menu', async () => {
  const { node, document } = page(); const control = setupRemoteSwitch({ document, ask: async () => ({ on: true, address: 'https://10.0.0.2:8420', key: 'abcd' }) }); await settle();
  node('remote-key-show').on.click(); assert.equal(node('remote-key').textContent, 'abcd'); await control.look(); assert.doesNotMatch(node('remote-key').textContent, /abcd/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), at = re => Number(css.match(re)[1]); assert.ok(at(/\.ai-takes\{[^}]*z-index:(\d+)/) > at(/\.studio-top:has\(\.practice-settings\[open\]\)\{z-index:(\d+)/));
});

test('issue 2150: 「暫停」 in a lesson another AI began turns no camera on, 「繼續」 of the person\'s own does', () => {
  const { node, document } = page(), kept = memory(), cam = { open: false, phase: 'idle' }, mic = { active: false }; let playing = true; // the AI began it
  const press = () => { playing = !playing; node('stage-play').on.click({ isTrusted: true }); }; // the lesson's own listener is the first (coach/lesson/panel.js)
  const media = setupDefaultMedia({ outside: () => true, playing: () => playing, document, wishStore: mediaWishStore(() => kept, undefined, false), micStore: mediaWishStore(() => kept, MIC_KEY), setInterval: () => null, camera: { mediaStatus: cam, async start() { cam.open = true; }, stop() {} }, voice: { mediaStatus: mic, enableListening() { mic.active = true; }, disableListening() {} } });
  media.begun(); press(); assert.equal(cam.open, false, '暫停'); assert.equal(mic.active, false); press(); assert.equal(cam.open, true, '繼續'); media.dispose();
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'); assert.match(app, /setupDefaultMedia\(\{[^\n]*playing:\(\)=>state\.playing/); assert.ok(app.indexOf('createLessonPanel({') < app.indexOf('setupDefaultMedia({askPerson,need'), 'the lesson turns first');
});

test('issue 2725: what an outside AI takes is said at her side, and her face in the middle stays free on every width', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), rule = css.match(/\.ai-takes\{[^}]*\}/)[0], [, rem, less] = rule.match(/max-width:min\(([\d.]+)rem,calc\(50vw - (\d+)px/);
  const left = Number(rule.match(/left:calc\([^;]*\+ (\d+)px\)/)[1]);
  for (const wide of [320, 375, 412, 768]) assert.ok(left + Math.min(rem * 16, wide / 2 - less) <= wide / 2 - 40, `${wide} wide: over her face`);
  assert.match(css, /\.studio:has\(\.ai-takes:not\(\[hidden\]\)\) \.camera-again\{[^}]*left:auto;right:/);
});
