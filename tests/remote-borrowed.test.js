// 讓 AI 操作 (docs/REMOTE.md): what an AI turned over goes back, with the real switches of the camera and the microphone (flow/default-media.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOW_TO_STOP } from '../src/flow/remote.js';
import { page, settle } from './helpers/remote-page.js';
import { createSoundOut } from '../src/devices/sound-out/index.js';
import { MIC_KEY } from '../src/devices/platform/media-wish.js';

const tell = async (p, name, on) => assert.equal((await p.remote.commands.call(name, on === undefined ? {} : { on })).ok, true, name);
const off = async (p, native) => { native.wifi = native.cloud = false; await p.remote.control.look(); await p.remote.cloud.look(); };

test('issue 2150: another course loads the page again: what the AI turned off stays so, whichever of the two switches is on; both off gives it back', async () => {
  for (const way of ['wifi', 'cloud']) {
    const kept = new Map([['yoga2.media.wish.v1', 'on']]), native = { wifi: way === 'wifi', cloud: way === 'cloud' }; let p = page({ kept, native }); await settle();
    await tell(p, 'set_local_ai', false);
    p = page({ kept, native }); await settle(); assert.deepEqual(p.said, ['AI off'], way);
    await off(p, native); assert.equal(p.said.at(-1), 'AI on', way);
  }
});

// ChengYeh, 2026-12-26: 「麥克風順序是電話先，再來是連上 MCP 的 AI，最後才是 Yoga 自己。AI 可以控制靜音、音樂和麥克風。」
test('issue 2477: an AI that comes finds the app\'s microphone shut; it may ask for it, not during a call; gone, the sound is as the person had it', async () => {
  let call = false; const heard = { coach: true, music: true }, sound = { heard: p => heard[p], turn: (p, on) => { heard[p] = on; } };
  const kept = new Map([['yoga2.media.wish.v1', 'on']]), native = { wifi: false, cloud: true }, p = page({ kept, native, call: () => call, sound }); await settle();
  assert.equal(p.mic.active, true, 'the switch is on and nobody has come: the person\'s');
  const handle = p.window.__yoga2Remote.handle, tool = (name, args) => handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  await tool('get_state', {}); assert.equal(p.mic.active, false, 'shut'); assert.equal(p.cam.open, false, 'the camera too');
  await tool('set_microphone', { on: true }); assert.equal(p.mic.active, false, 'asked for'); p.answer(true); assert.equal(p.mic.active, true); await tool('get_state', {}); assert.equal(p.mic.active, true, 'shut once, not at every question');
  await tool('set_microphone', { on: false }); call = true; const no = await tool('set_microphone', { on: true }); assert.match(no.body, /別的 App 正在通話/); assert.equal(p.mic.active, false); call = false;
  await tool('set_sound', { part: 'music', on: false }); assert.deepEqual(heard, { coach: true, music: false }); await tool('set_sound', { part: 'all', on: false }); assert.deepEqual(heard, { coach: false, music: false });
  await off(p, native); assert.deepEqual(heard, { coach: true, music: true }); assert.equal(p.mic.active, false, 'nothing opens by itself');
});

test('issue 2477: in the Cosplay 館 the AI reads what is under the picture and changes the coach to 阿中; what takes a thing of the person\'s away stays theirs', async () => {
  const pressed = []; let options = [{ index: 0, text: 'Luna', lacks: '現在的教練' }, { index: 1, text: '阿橘' }, { index: 2, text: '阿中', side: '6.9 MB' }, { index: 5, text: '換衣服' }];
  const room = { state: { phase: 'choose', level: 'cosplay', levels: [] }, inLevel: () => true, asks: () => ({ ask: '想讓誰當教練？', options }), answer: index => { pressed.push(index); return true; } };
  const p = page({ kept: new Map(), native: { wifi: true, cloud: false }, levels: () => room }); await settle(); const call = (name, args = {}) => p.remote.commands.call(name, args), asked = async () => (await call('get_state')).data.question;
  const q = await asked(); assert.equal(q.ask, '想讓誰當教練？'); assert.deepEqual(q.options.map(o => o.text), ['Luna', '阿橘', '阿中', '換衣服']); assert.equal(q.options[0].why_not, '現在的教練');
  assert.equal((await call('choose', { number: q.options.find(o => o.text === '阿中').number })).ok, true); assert.deepEqual(pressed, [2]); assert.equal((await call('choose', { number: 1 })).ok, false);
  options = [{ index: 0, text: '造型 1', side: '按一下拿掉' }, { index: 1, text: '① 上傳你家寵物的照片', tap: true }, { index: 2, text: '綁定新手機', side: '給一個綁定碼' }, { index: 3, text: '小鎮的貓狗', side: '不用照片，直接帶' }, { index: 4, text: '回上一頁' }];
  const then = (await asked()).options; assert.deepEqual(then.map(o => Boolean(o.person_only)), [true, true, true, false, false]); assert.equal((await call('choose', { number: 1 })).ok, false); assert.equal(pressed.length, 1);
});

test('issue 2150: what the person turned on again after the AI had turned it off stays on when another course loads the page again', async () => {
  const kept = new Map([['yoga2.media.wish.v1', 'on']]), here = new Map(), visit = { getItem: k => here.get(k) ?? null, setItem: (k, v) => here.set(k, String(v)), removeItem: k => here.delete(k) }, native = { wifi: true, cloud: false };
  const quiet = () => ({ setMuted() {}, audioContext: null }), soundOf = () => createSoundOut({ window: {}, makeMusic: quiet, makeCheer: quiet });
  let sound = soundOf(), p = page({ kept, native, sound, visit }); await settle();
  const tool = (name, args = {}) => p.window.__yoga2Remote.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  await tool('set_sound', { part: 'all', on: false }); assert.equal(p.media.micWish, false, 'the AI is there'); assert.equal(sound.heard('coach'), false);
  const load = async () => { sound = soundOf(); p = page({ kept, native, sound, visit }); await settle(); };
  await load(); assert.equal(sound.heard('coach'), false, 'nobody pressed anything: as the AI had it');
  sound.asPerson(); p.media.setMic(true); p.answer(true); await load(); assert.equal(sound.heard('coach'), true, 'the person pressed 聲音'); assert.equal(sound.heard('music'), true);
  await tool('is_speaking'); assert.equal(p.media.micWish, true, 'shut once when the AI came, not again on each page');
  await off(p, native); assert.equal(here.size, 0); assert.equal(p.media.micWish, true, 'the person opened it'); native.wifi = true; await load(); await tool('get_state'); assert.equal(p.media.micWish, false, 'gone and come again: once more');
});

test('issue 2434: an AI that has asked nothing for ten minutes is gone: her sound is the person\'s again, with the switch still on; the microphone waits for the person', async t => {
  const p = page({ kept: new Map([['yoga2.media.wish.v1', 'on']]), native: { wifi: false, cloud: true } }); await settle(); const start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now);
  await p.window.__yoga2Remote.handle({ method: 'GET', path: '/state', headers: {}, body: '' }); assert.equal(p.mic.active, false, 'it is here');
  now = start + 9.5 * 60000; p.looks.forEach(f => f()); assert.equal(p.mic.active, false, 'quiet for nine minutes and a half'); now = start + 10 * 60000 + 1; p.looks.forEach(f => f()); assert.equal(p.mic.active, false); assert.equal(p.cam.open, false); p.press('mic-toggle'); assert.equal(p.mic.active, false, 'the card first'); p.answer(true); assert.equal(p.mic.active, true);
});

test('issue 2150: the host asking what the app can do, as the phone comes to it, is no AI: the person is still heard; the first thing an AI does shuts the microphone', async () => {
  const p = page({ kept: new Map([['yoga2.media.wish.v1', 'on']]), native: { wifi: false, cloud: true } }); await settle(); assert.equal(p.mic.active, true);
  const ask = (method, params = {}) => p.window.__yoga2Remote.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 0, method, params }) });
  for (const what of ['initialize', 'tools/list', 'server/discover', 'ping']) await ask(what); assert.equal(p.mic.active, true, 'nobody is there yet'); assert.equal(p.media.micWish, true);
  await ask('tools/call', { name: 'is_speaking', arguments: {} }); assert.equal(p.mic.active, false);
});

test('issue 2532: restart_sound says what became of the sound, and moves no switch', async () => {
  let call = false, became = 'playing', muted = false, asked = 0; const heard = { coach: true, music: true }, turned = [], sound = { heard: p => !muted && heard[p], turn: (p, on) => { turned.push(p); heard[p] = on; }, get muted() { return muted; }, restart: async () => { asked++; return became; } };
  const kept = new Map([['yoga2.media.wish.v1', 'on']]), p = page({ kept, native: { wifi: false, cloud: true }, call: () => call, sound }); await settle(); turned.length = 0;
  const restart = async () => (await p.remote.commands.call('restart_sound')); assert.equal((await restart()).data.music, 'playing');
  became = 'none'; assert.match((await restart()).text, /沒有要放的音樂/); became = 'stopped'; assert.match((await restart()).text, /點一下畫面/); call = true; assert.match((await restart()).text, /通話/); assert.deepEqual(turned, []);
  const before = asked; heard.music = false; assert.equal((await restart()).data.music, 'off_by_ai'); muted = true; const off = await restart(); assert.deepEqual(off.data, { coach: 'off', music: 'off' }); assert.match(off.text, /使用者自己關的/); assert.equal(asked, before, 'what is off is left off'); assert.deepEqual(turned, []);
});

test('issue 2539: the two numbers at the top left are in get_state by their names, 0 to 9, as the person reads them; not measured, null', async () => {
  let shown = { inFrame: 5, match: 0 }; const p = page({ kept: new Map(), native: { wifi: true, cloud: false }, pose: () => ({ mediaStatus: { open: true }, shownScores: shown }) }); await settle();
  const scores = async () => (await p.remote.commands.call('get_state')).data.scores; assert.deepEqual(await scores(), { in_frame: 5, like_coach: 0, of: 9, words: '在鏡頭 5（0 到 9），像教練 0（0 到 9）' });
  shown = { inFrame: 0, match: null }; assert.deepEqual(await scores(), { in_frame: 0, like_coach: null, of: 9, words: '在鏡頭 0（0 到 9），像教練 —（0 到 9）' }); shown = null; assert.equal(await scores(), null);
});

const visitOf = here => ({ getItem: k => here.get(k) ?? null, setItem: (k, v) => here.set(k, String(v)), removeItem: k => here.delete(k) });
const asks = p => (name, args = {}) => p.window.__yoga2Remote.handle({ method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });

test('issue 2649: the app killed and opened anew: her voice is the person\'s at once, the camera and the microphone wait for them; the page of another course keeps what the AI set', async () => {
  const kept = new Map([['yoga2.media.wish.v1', 'on']]), native = { wifi: true, cloud: false }; let here = new Map(), heard, p;
  const open = async () => { heard = { coach: true, music: true }; p = page({ kept, native, visit: visitOf(here), sound: { heard: k => heard[k], turn: (k, on) => { heard[k] = on; } } }); await settle(); };
  await open(); await asks(p)('set_sound', { part: 'all', on: false }); assert.deepEqual(heard, { coach: false, music: false }); assert.equal(p.media.micWish, false);
  await open(); assert.deepEqual(heard, { coach: false, music: false }, 'another course: as the AI had it'); assert.equal(p.media.micWish, false);
  here = new Map(); await open(); assert.deepEqual(heard, { coach: true, music: true }, 'opened anew: no ten minutes to wait'); assert.equal(p.media.micWish, false); assert.equal(p.cam.open, false);
  p.remote.control.look(); await settle(); assert.deepEqual(heard, { coach: true, music: true }, 'the menu opened later turns nothing off again');
});

test('issue 2650: an AI comes: how to stop her is said and shown once, not at every question, nor on the page of another course; it stays over what the AI looks at', async t => {
  const kept = new Map([['yoga2.media.wish.v1', 'on']]), native = { wifi: true, cloud: false }, here = new Map(); let p = page({ kept, native, visit: visitOf(here) }); await settle();
  assert.deepEqual(p.told, []); await asks(p)('get_talk'); const chip = p.node('ai-takes'); assert.deepEqual(p.told, [HOW_TO_STOP]); assert.equal(chip.hidden, false); assert.equal(chip.textContent, `${HOW_TO_STOP}\n外部 AI 正在看說過的話`); assert.match(HOW_TO_STOP, /相機和麥克風先關掉.*暫停/);
  await asks(p)('get_state'); assert.equal(p.told.length, 1); p = page({ kept, native, visit: visitOf(here) }); await settle(); await asks(p)('get_state'); assert.deepEqual(p.told, []);
  const later = Date.now() + 13000; t.mock.method(Date, 'now', () => later); await asks(p)('get_talk'); assert.equal(p.node('ai-takes').textContent, '外部 AI 正在看說過的話');
});

test('issue 2651: the AI has her do something: the screen stays on for some minutes; looking alone does not keep it on; the AI gone, it may lock', async t => {
  const native = { wifi: true, cloud: false }, p = page({ kept: new Map(), native, visit: visitOf(new Map()) }); await settle(); const start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now);
  assert.equal(p.remote.acting(), false); await asks(p)('get_state'); await asks(p)('do_steps', { steps: [{ name: 'get_state' }] }); assert.equal(p.remote.acting(), false);
  await asks(p)('set_microphone', { on: false }); assert.equal(p.remote.acting(), true); now += 2.9 * 60000; assert.equal(p.remote.acting(), true); now += .2 * 60000; assert.equal(p.remote.acting(), false);
  await asks(p)('set_microphone', { on: false }); await off(p, native); assert.equal(p.remote.acting(), false);
});

// ChengYeh, 2026-12-27: 「外部大語言LLM 連進來的時候、camera & mic 都要關閉，如果人同意的時候再打開」「整個相機跟麥克風關到跟一開始打開app 一樣要授權」
const BOTH = [['yoga2.media.wish.v1', 'on'], [MIC_KEY, 'on']];
test('issue 2774: an AI comes in: camera and microphone are shut as when the app was first opened, and nothing opens them but the person\'s agreement', async t => {
  const native = { wifi: false, cloud: true }, kept = new Map(BOTH), p = page({ kept, native, visit: visitOf(new Map()) }); await settle(); assert.deepEqual([p.cam.open, p.mic.active], [true, true]);
  const picture = await asks(p)('camera_picture'); assert.match(picture.body, /相機沒開/, 'not even the first thing it asks for is a picture'); assert.deepEqual([p.cam.open, p.mic.active], [false, false]); assert.equal(kept.has('yoga2.media.wish.v1'), false, 'forgotten, not off');
  const start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now); for (const s of [3, 20, 60, 300]) { now = start + s * 1000; p.media.check(); } p.media.start(); p.media.begun(); assert.deepEqual([p.cam.open, p.mic.active, p.card()], [false, false, null], 'every few seconds, back in front, a lesson the AI began');
  p.press('camera-toggle'); assert.equal(p.cam.open, false); assert.equal(p.card(), '打開相機？'); assert.match(p.node('ask-person-words').textContent, /也會給它/); p.answer(false); p.media.check(); assert.equal(p.cam.open, false, '不要');
  p.press('camera-toggle'); p.answer(true); assert.deepEqual([p.cam.open, p.mic.active], [true, false], 'the camera alone was agreed to');
  p.press('camera-toggle'); assert.equal(p.cam.open, false); p.press('camera-toggle'); assert.equal(p.cam.open, true, 'agreed once, no card again'); p.press('mic-toggle'); assert.equal(p.card(), '打開麥克風？'); p.answer(true); assert.deepEqual([p.cam.open, p.mic.active], [true, true]);
});
test('issue 2774: the AI asks for the microphone, the person answers; with the camera shut one card says why both; it opens neither itself', async () => {
  const native = { wifi: true, cloud: false }, p = page({ kept: new Map(BOTH), native, visit: visitOf(new Map()) }); await settle(); await asks(p)('get_state');
  const r = await asks(p)('set_microphone', { on: true }); assert.match(r.body, /等他按/); assert.equal(p.mic.active, false); assert.equal(p.card(), '打開麥克風和相機？'); assert.match(p.node('ask-person-words').textContent, /嘴巴在動/); p.answer(true); await settle(); assert.deepEqual([p.cam.open, p.mic.active], [true, true]); assert.match((await asks(p)('get_answer')).body, /microphone_on/);
  await asks(p)('set_microphone', { on: false }); assert.equal(p.mic.active, false); await asks(p)('set_microphone', { on: true }); assert.equal(p.mic.active, false, 'each time it asks'); p.answer(false); await asks(p)('camera_off'); await asks(p)('ask_camera_on'); assert.equal(p.cam.open, false); p.answer(true); assert.equal(p.cam.open, true);
});
test('issue 2774: what was agreed to holds over another course\'s page; the AI gone, what is shut stays shut; it comes again, all is shut and asked anew; the person\'s 「開始帶練」 asks for both', async t => {
  const native = { wifi: true, cloud: false }, kept = new Map(BOTH), here = new Map(); let p = page({ kept, native, visit: visitOf(here) }); await settle(); await asks(p)('get_state');
  p.node('stage-play').on.click({ isTrusted: true }); assert.equal(p.card(), '打開相機和麥克風？'); p.answer(true); assert.deepEqual([p.cam.open, p.mic.active], [true, true]);
  p = page({ kept, native, visit: visitOf(here) }); await settle(); await asks(p)('get_state'); assert.deepEqual([p.cam.open, p.mic.active, p.card()], [true, true, null]);
  const start = Date.now(); let now = start; t.mock.method(Date, 'now', () => now); now += 11 * 60000; p.looks.forEach(f => f()); assert.equal(p.cam.open, true, 'the person agreed: theirs'); await asks(p)('get_state'); assert.deepEqual([p.cam.open, p.mic.active], [false, false], 'come again');
  await off(p, native); assert.deepEqual([p.cam.open, p.mic.active], [false, false]); p.media.check(); p = page({ kept, native }); await settle(); assert.deepEqual([p.cam.open, p.mic.active], [false, false], 'nor when the app is opened again');
  p.media.begun(); p.media.begun(); assert.equal(p.card(), '打開相機和麥克風？', 'the next lesson asks, as the first ever did'); p.answer(false); p.media.begun(); assert.equal(p.card(), null, 'an answer'); assert.equal(p.cam.open, false);
});
