// The table 「相機和麥克風」 of docs/REMOTE.md, row by row (issue 2774), with the real switches of the camera and the microphone (flow/default-media.js), the real switch of
// 「讓 AI 操作」 and the real card. ChengYeh, 2026-12-27: 「MCP 開啟時，要先關閉相機跟麥克風，要開的時候要同意畫面，點同意」「整個相機跟麥克風關到跟一開始打開app 一樣要授權」
// 「只要畫面表示人禁止相機，就要關掉相機；畫面表示人禁止mic ，就要關掉mic」
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page, settle } from './helpers/remote-page.js';
import { setupRemoteSwitch, NOT_SHUT } from '../src/devices/platform/remote-switch.js';
import { MIC_KEY } from '../src/devices/platform/media-wish.js';

const BOTH = () => new Map([['yoga2.media.wish.v1', 'on'], [MIC_KEY, 'on']]), visitOf = here => ({ getItem: k => here.get(k) ?? null, setItem: (k, v) => here.set(k, String(v)), removeItem: k => here.delete(k) });
const asks = p => (name, args = {}) => p.window.__yoga2Remote.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
const devices = p => [p.cam.open, p.mic.active], SHUT = [false, false], OPEN = [true, true];
/** A phone on which the person has both open in a lesson, and then turns 「讓 AI 操作」 on by its own switch and the consent. */
async function turnedOn(way = 'remote') {
  const native = { wifi: false, cloud: false }, here = new Map(), kept = BOTH(), p = page({ kept, native, visit: visitOf(here) }); await settle(); assert.deepEqual(devices(p), OPEN, 'as the person had them');
  const order = []; native.asked = what => { if (/on$/.test(what)) { order.push([what, ...devices(p)]); native[way === 'remote' ? 'wifi' : 'cloud'] = true; } };
  const box = p.node(`${way}-toggle`); box.checked = true; const turning = box.on.change(); p.node('ai-consent-yes').onclick(); await turning; await settle(); return { p, native, here, kept, order };
}

test('issue 2774: the switch goes on, over the Wi-Fi or the cloud: both are shut before anybody can come in; not agreed, nothing changes', async () => {
  for (const way of ['remote', 'cloud']) { const { p, order, kept } = await turnedOn(way); assert.equal(order.length, 1, way); assert.deepEqual(order[0].slice(1), SHUT, `${way}: shut first, then opened to the AI`); assert.deepEqual(devices(p), SHUT); assert.equal(kept.has('yoga2.media.wish.v1'), false, 'forgotten, not off'); assert.equal(p.gave.at(-1), true, 'given back at once, not after her sentence'); }
  const native = { wifi: false, cloud: false }, p = page({ kept: BOTH(), native, visit: visitOf(new Map()) }); await settle(); const box = p.node('remote-toggle'); box.checked = true; const turning = box.on.change(); p.node('ai-consent-no').onclick(); await turning; assert.deepEqual(devices(p), OPEN);
});
test('issue 2774: a camera or a microphone that does not shut: the switch stays off and says why', async () => {
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { textContent: '', on: {}, addEventListener(t, f) { this.on[t] = f; } }); return nodes.get(id); }, told = [], document = { getElementById: node, body: { classList: { toggle() {} } } };
  setupRemoteSwitch({ document, ask: async what => { told.push(what); return { on: what === 'on' }; }, consent: async () => true, before: async () => false }); await settle(); node('remote-toggle').checked = true; await node('remote-toggle').on.change();
  assert.deepEqual(told, ['look']); assert.equal(node('remote-toggle').checked, false); assert.equal(node('remote-status').textContent, NOT_SHUT);
});
test('issue 2774: shut, nothing opens them by itself: not the seconds that go by, not coming back to the front, not a lesson the AI began, not the first picture it asks for', async t => {
  const { p } = await turnedOn(), start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now);
  for (const s of [3, 20, 60, 300]) { now = start + s * 1000; p.media.check(); } p.media.start(); p.media.begun(); assert.deepEqual([...devices(p), p.card()], [...SHUT, null]);
  assert.match((await asks(p)('camera_picture')).body, /相機沒開/); assert.match(p.told.at(-1), /相機和麥克風先關掉了/); assert.deepEqual(devices(p), SHUT);
});
test('issue 2774: whoever wants one open, the card comes first, each its own: the buttons, words, 「開始帶練」, the AI', async () => {
  const { p } = await turnedOn(); p.press('camera-toggle'); assert.deepEqual([...devices(p), p.card()], [...SHUT, '打開相機？']); assert.match(p.node('ask-person-words').textContent, /相機畫面（你本人）會給連上的 AI/); p.answer(false); p.media.check(); assert.deepEqual(devices(p), SHUT, '不要');
  p.media.setCamera(true); assert.equal(p.card(), '打開相機？', 'said'); p.answer(true); assert.deepEqual(devices(p), [true, false], 'the camera alone was agreed to');
  p.press('mic-toggle'); assert.equal(p.card(), '打開麥克風？'); assert.match(p.node('ask-person-words').textContent, /辨識出來的字會給連上的 AI，不是錄音/); p.answer(true); assert.deepEqual(devices(p), OPEN);
  p.press('camera-toggle'); assert.deepEqual(devices(p), SHUT, 'the camera off, the microphone too'); p.press('camera-toggle'); assert.deepEqual([...devices(p), p.card()], [...OPEN, null], 'agreed already');
  const q = (await turnedOn()).p; q.node('stage-play').on.click({ isTrusted: true }); assert.equal(q.card(), '打開相機？'); q.answer(true); assert.equal(q.card(), '打開麥克風？'); assert.deepEqual(devices(q), [true, false]); q.answer(false); assert.deepEqual(devices(q), [true, false], 'the camera, not the microphone');
  const m = (await turnedOn()).p; m.press('mic-toggle'); assert.equal(m.card(), '打開相機？'); assert.match(m.node('ask-person-words').textContent, /嘴巴在動/); m.answer(true); assert.equal(m.card(), '打開麥克風？'); m.answer(true); assert.deepEqual(devices(m), OPEN);
  const a = (await turnedOn()).p; assert.match((await asks(a)('set_microphone', { on: true })).body, /等他按/); assert.equal(a.card(), '打開相機？'); assert.match(a.node('ask-person-words').textContent, /外部 AI 請你打開相機/); a.answer(true); assert.equal(a.card(), '打開麥克風？'); assert.deepEqual(devices(a), [true, false]); a.answer(true); await settle(); assert.deepEqual(devices(a), OPEN); assert.match((await asks(a)('get_answer')).body, /microphone_on/);
  await asks(a)('set_microphone', { on: false }); assert.deepEqual(devices(a), [true, false], 'it may shut it'); await asks(a)('set_microphone', { on: true }); assert.deepEqual(devices(a), [true, false], 'and asks each time'); a.answer(false); await asks(a)('camera_off'); await asks(a)('ask_camera_on'); assert.deepEqual([...devices(a), a.card()], [...SHUT, '打開相機？']);
});
test('issue 2774: agreed: an AI that comes, goes and comes again, and another course\'s page, ask nothing more; the app opened anew with the switch on begins shut and asks', async t => {
  const { p, native, here, kept } = await turnedOn(); p.press('camera-toggle'); p.answer(true); p.press('mic-toggle'); p.answer(true);
  const start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now); await asks(p)('get_state'); assert.deepEqual(devices(p), OPEN, 'the AI came'); assert.doesNotMatch(p.told.at(-1), /關/); now += 11 * 60000; p.looks.forEach(f => f()); await asks(p)('get_state'); assert.deepEqual(devices(p), OPEN, 'and came again');
  const other = page({ kept, native, visit: visitOf(here) }); await settle(); await asks(other)('get_state'); assert.deepEqual([...devices(other), other.card()], [...OPEN, null], 'another course');
  const anew = page({ kept, native, visit: visitOf(new Map()) }); assert.deepEqual(devices(anew), SHUT, 'not even for the moment before the phone says that the switch is on'); await settle(); assert.deepEqual(devices(anew), SHUT); anew.press('camera-toggle'); assert.equal(anew.card(), '打開相機？');
});
test('issue 2774: the switch off: what is open stays, what is shut stays shut, and the next lesson asks as the first ever did', async () => {
  const { p, native, kept } = await turnedOn(); native.wifi = false; await p.remote.control.look(); await p.remote.cloud.look(); p.media.check(); assert.deepEqual(devices(p), SHUT);
  const next = page({ kept, native, visit: visitOf(new Map()) }); await settle(); assert.deepEqual(devices(next), SHUT); next.media.begun(); next.media.begun(); assert.equal(next.card(), '打開相機？'); assert.match(next.node('ask-person-words').textContent, /要再打開，要你同意/); next.answer(false); next.media.begun(); assert.deepEqual([...devices(next), next.card()], [...SHUT, null], 'an answer');
});
test('issue 2774: a button that shows a device as shut means it is: refused or no camera, an open microphone is shut and none is opened; seen again, it hears again', async () => {
  for (const error of ['NotAllowedError', 'NotFoundError']) {
    const p = page({ kept: BOTH(), native: { wifi: false, cloud: false }, visit: visitOf(new Map()) }); await settle(); assert.deepEqual(devices(p), OPEN);
    Object.assign(p.cam, { open: false, phase: 'error', error }); p.media.check(); assert.equal(p.node('mic-toggle').dataset.look, 'blocked', error); assert.equal(p.mic.active, false, error); assert.equal(p.gave.at(-1), true, 'at once'); p.media.check(); assert.equal(p.mic.active, false);
    Object.assign(p.cam, { open: true, phase: 'active', error: null }); p.media.check(); assert.deepEqual(devices(p), OPEN);
  }
  const p = page({ kept: BOTH(), native: { wifi: false, cloud: false }, visit: visitOf(new Map()) }); await settle(); p.press('mic-toggle'); assert.deepEqual([...devices(p), p.gave.at(-1)], [true, false, true]); p.press('camera-toggle'); assert.deepEqual(devices(p), SHUT);
  const swift = readFileSync('ios/Yoga2/SpeechBridge.swift', 'utf8'); assert.match(swift, /case "off-now": microphoneOff\(\)/); assert.match(readFileSync('src/devices/platform/sound-session.js', 'utf8'), /now \? `\$\{cmd\}-now` : cmd/); assert.match(readFileSync('src/app.js', 'utf8'), /micOff:now=>soundSession\.microphoneOff\(now\),startsShut:\(\)=>leftOn\(window\)/);
});
test('issue 2774: what an AI takes of the camera is said on the screen, the joints too; the table is in REMOTE.md with every row', async () => {
  const p = page({ kept: new Map(), native: { wifi: true, cloud: false }, pose: () => ({ mediaStatus: { open: true } }) }); await settle(); await asks(p)('get_pose'); assert.match(p.node('ai-takes').textContent, /外部 AI 正在看姿勢/);
  const doc = readFileSync('docs/REMOTE.md', 'utf8'), table = doc.slice(doc.indexOf('\n## 相機和麥克風')).split('\n').filter(l => l.startsWith('| ')).map(l => l.split('|').slice(1, 4).map(c => c.trim()));
  for (const row of [['第一次打開 App', '關', '關'], ['按鈕是關著，或沒有權限的樣子', '關', '關'], ['切到背景', '關', '關'], ['打開「讓 AI 操作」（同一個 Wi-Fi 或雲端）', '關', '關'], ['開關開著，要開相機或麥克風', '問', '問'], ['開關開著，同意過', '開', '開'], ['開關開著，App 關掉再打開', '關', '關'], ['關掉「讓 AI 操作」', '不變', '不變']]) assert.ok(table.some(r => r.join() === row.join()), row[0]);
});
