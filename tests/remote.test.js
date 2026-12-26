// issue 2271: an AI works the app by REST and MCP. The commands, the guide and the answers are run here with a fake app; the native side's rules
// (the switch, the key, the Wi-Fi) are ios/Yoga2/RemoteGuard.swift (tests/remote-native.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRemoteCommands, REMOTE_TOOLS, SAY_MOST } from '../src/flow/remote-commands.js';
import { createRemoteHttp, agentGuide, MCP_NOW } from '../src/flow/remote-http.js';
import { introduction, setupRemoteSwitch } from '../src/devices/platform/remote-switch.js';
import { AGREED, askConsent } from '../src/devices/platform/ai-consent.js';
import { createPages, createRemoteDiary, PAGE } from '../src/flow/remote-diary.js';
import { createBorrowed, pictureOf } from '../src/flow/remote.js';
import { COACH_TOOLS, LEVEL_TOOLS } from '../src/coach/talk/coach-tools.js';

function fake({ rest = null /* the Tour's rest between two: tour.js wait(), goOn() */, hall = true, lesson = true, show = false, tour = false, inLevel = false, cam = true, ready = true, audible = true } = {}) {
  const log = [], app = {
    ready: () => ready, state: () => ({ place: hall ? 'hall' : 'town' }), inHall: () => hall, inLesson: () => lesson, speaking: () => ({ speaking: true, waiting: false }),
    courses: () => [{ id: 'basic', name: '基本', current: true, lessons: [{ number: 1, name: '上舉' }, { number: 2, name: '側彎' }] }, { id: 'yoga1', name: '瑜伽一', current: false, lessons: [{ number: 1, name: '山式' }] }],
    levels: () => ({ ...(rest ? { tourWait: on => (on ? rest.wait() : rest.goOn()) } : {}), tourRunning: tour, inLevel: () => inLevel, state: { done: ['a'], levels: [{ id: 'a', number: 1, name: '瑜伽館' }, { id: 'b', number: 2, name: '看房' }] }, command: s => { log.push(['level', s.name]); return show ? `表演：${s.name}` : null; } }),
    town: () => ({ active: () => !hall, api: { call: (name, args) => { log.push(['town', name, args]); return hall && name !== 'set_play_mode' && !LEVEL_TOOLS.includes(name) ? { ok: false, error: '請先離開瑜伽館' } : { ok: true, text: `做 ${name}` }; } } }),
    lesson: { start: n => log.push(['start', n]), open: (c, n) => log.push(['open', c, n]), dispatch: a => log.push(['course', a]) },
    menu: { open: () => log.push(['menu', true]), close: () => log.push(['menu', false]) }, press: id => log.push(['press', id]),
    option: () => ({ on: false, press: () => log.push(['option']) }), quiet: () => log.push(['quiet']), coachFile: { get: async () => ({ part: 1 }), add: async () => ({ ok: true, text: '好' }), restore: async () => ({ ok: true, text: '好' }) }, screen: () => ({ words: '瑜伽館裡。', things: [] }), body: { read: () => ({ joints: {} }), hold: () => ({ name: '深蹲', seconds: 13 }), move: () => ({ ok: true, steps: 1, now: {} }), place: () => ({ ok: true, said: '右手放下來', steps: 1, now: {} }), undo: () => 1, save: () => ({ ok: true, text: '好' }) }, settings: { all: () => [], set: (n, v) => { log.push(['set', n, v]); return { ok: true, value: v }; } }, performance: { now: () => ({}), mark: w => log.push(['mark', w]) }, cats: { list: () => [], go: () => true, leave: () => true }, question: () => ({ ask: '?', options: [{ number: 1, text: '甲' }] }), answer: () => true, packs: { get: () => ({ packs: [] }), add: () => ({ ok: true, text: '好' }), back: () => '好' }, look: { hold: w => { log.push(['hold', w]); return true; }, reset: () => log.push(['reset']), now: () => ({ turn: 0 }), kitten: () => false }, say: t => { log.push(['say', t]); return audible; }, picture: () => ({ mime: 'image/jpeg', base64: 'QUJD' }), camera: () => (cam ? { mime: 'image/jpeg', base64: 'TUU=' } : null), pose: () => ({ camera: 'active' }), talk: since => ({ at: 9, talk: [{ who: 'person', text: '好', since }] }), context: ({ since, next }) => (next === 'old' ? null : { page: 1, pages: 2, next: '1-2', blocks: [{ since }] }),
    restartSound: async () => ({ ok: true, text: '好。', data: {} }), sound: (part, on) => { log.push(['sound', part, on]); return { ok: true, text: '好' }; },
    microphone: on => { log.push(['mic', on]); return cam ? { ok: true, text: '好' } : { ok: false, error: '相機關著' }; }, localAI: on => { log.push(['ai', on]); return { ok: true, text: '好' }; }, cameraOff: () => { log.push(['camera off']); return { ok: true, text: '好' }; }, askCamera: () => ({ ok: true }), things: { list: () => [], askRemove: () => ({ ok: true }) }, asked: () => null, map: () => ({ levels: [] }), talks: { now: () => ({}), wait: async () => ({ happened: true }) }, carCameras: on => { log.push(['car cameras', on]); return true; }, report: { fill: () => ({ ok: true }), now: () => ({ note: '', sending: false, says: '' }) },
  };
  const commands = createRemoteCommands(app); return { log, commands, http: createRemoteHttp({ commands, version: '9.9.9' }) };
}
const ask = async (http, method, path, body, headers = {}) => { const r = await http.handle({ method, path, headers, body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body) }); return { ...r, json: r.type.startsWith('application/json') && r.body ? JSON.parse(r.body) : null }; };
const PV = 'io.modelcontextprotocol/protocolVersion', CC = 'io.modelcontextprotocol/clientCapabilities';
const modern = (http, method, params = {}, headers = {}) => ask(http, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { [PV]: MCP_NOW, [CC]: {} } } }, { 'mcp-protocol-version': MCP_NOW, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers });

test('issue 2271: every command in the list is done by something, and the guide tells each of them', async () => {
  const guide = agentGuide();
  for (const tool of REMOTE_TOOLS) {
    assert.match(tool.name, /^[a-z_]+$/); assert.equal(tool.inputSchema.type, 'object'); assert.ok(guide.includes(`| \`${tool.name}\` |`), `the guide leaves out ${tool.name}`);
    const args = {}; for (const key of tool.inputSchema.required || []) { const p = tool.inputSchema.properties[key]; args[key] = p.type === 'array' ? [{ name: 'get_state' }] : p.enum ? p.enum[0] : p.type === 'boolean' ? true : p.type === 'string' ? '好' : p.minimum ?? 1; }
    for (const how of [{}, { hall: false, lesson: false }, { show: true, tour: true }]) { const r = await fake(how).commands.call(tool.name, args); assert.notEqual(r.why, 'failed', `${tool.name}: ${r.error}`); assert.notEqual(r.why, 'arguments', `${tool.name}: ${r.error}`); assert.notEqual(r.why, 'unknown'); }
  }
  assert.equal(new Set(REMOTE_TOOLS.map(t => t.name)).size, REMOTE_TOOLS.length); for (const t of COACH_TOOLS) assert.ok(REMOTE_TOOLS.some(r => r.name === t.name), t.name);
});

test('issue 2562: an action is answered as soon as the app has it, not when it is done: only these wait, and the time limits are the line\'s', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // no time goes by: whatever waits for some stays unanswered
  const WAITS = ['wait_for', 'do_steps', 'restart_sound', 'screenshot', 'camera_picture', 'get_coach_file', 'add_coach_file', 'restore_coach'];
  for (const tool of REMOTE_TOOLS.filter(x => !WAITS.includes(x.name))) for (const how of [{}, { hall: false, lesson: false }, { show: true }]) {
    const args = {}; for (const key of tool.inputSchema.required || []) { const p = tool.inputSchema.properties[key]; args[key] = p.enum ? p.enum[0] : p.type === 'boolean' ? true : p.type === 'string' ? '好' : p.minimum ?? 1; }
    let said = null; fake(how).commands.call(tool.name, args).then(r => { said = r; }); for (let i = 0; i < 20 && !said; i++) await null; assert.ok(said, `${tool.name} keeps the AI waiting`);
  }
  const { commands } = fake({}); let done = null; commands.call('do_steps', { steps: [{ name: 'get_state' }, { name: 'get_state' }] }).then(r => { done = r; }); for (let i = 0; i < 40; i++) await null; assert.equal(done?.ok, true, 'steps without a wait: at once');
  done = null; commands.call('do_steps', { steps: [{ name: 'get_state', wait: 2 }, { name: 'get_state' }] }).then(r => { done = r; }); for (let i = 0; i < 40; i++) await null; assert.equal(done, null); t.mock.timers.tick(2000); for (let i = 0; i < 40; i++) await null; assert.equal(done?.ok, true, 'a wait that was asked for');
});

test('issues 2271, 2297: what stays closed is not in the list: turning the camera on, sending a report, deleting, uploading, the key', () => {
  assert.deepEqual(REMOTE_TOOLS.map(t => t.name).filter(n => /report/.test(n)), ['fill_report', 'get_report'], 'filled in and read; the press that makes it public is the person\'s');
  assert.deepEqual(REMOTE_TOOLS.map(t => t.name).filter(n => /send|submit|delete|remove|upload|key|remote|photo/.test(n)), ['ask_remove'], 'asked for only');
  assert.deepEqual(REMOTE_TOOLS.map(t => t.name).filter(n => /camera/.test(n)), ['camera_picture', 'camera_off', 'ask_camera_on', 'camera', 'camera_to', 'taxi_cameras'], 'the person\'s: looked through and turned off, asked for, never turned on; the last three are the 3D\'s');
  assert.match(REMOTE_TOOLS.find(t => t.name === 'ask_camera_on').description, /他按「同意」才開。你不能代按/);
});

test('issue 2271: arguments are checked before anything is done', async () => {
  const { commands, log } = fake();
  for (const [name, args] of [['speed', { rate: 3 }], ['seek', {}], ['seek', { seconds: 'x' }], ['walk', { direction: 'up', distance_cm: 100 }], ['walk', { direction: 'left', distance_cm: 999999 }], ['play', { a: 1 }], ['play', []], ['say', { text: ' ' }], ['say', { text: '字'.repeat(SAY_MOST + 1) }], ['set_setting', { name: '__proto__', value: 'on' }], ['start_lesson', { course: 'nothing' }], ['start_lesson', { number: 9 }]])
    assert.equal((await commands.call(name, args)).why, 'arguments', `${name} ${JSON.stringify(args)}`);
  assert.equal((await commands.call('constructor', {})).why, 'unknown'); assert.deepEqual(log, []);
});

test('issue 2271: a lesson: this course starts in the hall, another loads its page; pause is the show\'s while a show is on', async () => {
  let f = fake(); assert.equal((await f.commands.call('start_lesson', { number: 2 })).ok, true); assert.deepEqual(f.log.at(-1), ['start', 2]);
  const other = await f.commands.call('start_lesson', { course: 'yoga1' }); assert.equal(other.data.reloading, true); assert.deepEqual(f.log.at(-1), ['open', 'yoga1', 1]);
  f = fake({ hall: false, lesson: false }); await f.commands.call('start_lesson', {}); assert.deepEqual(f.log.at(-1), ['open', 'basic', 1], 'from the town: the page of the course');
  assert.equal((await f.commands.call('play')).why, 'now');
  f = fake(); await f.commands.call('pause'); assert.deepEqual(f.log.at(-1), ['course', { type: 'pause', by: 'remote' }]);
  f = fake({ show: true }); await f.commands.call('pause'); assert.deepEqual(f.log, [['level', 'show_pause']]);
  f = fake({ hall: false, lesson: false, inLevel: true }); assert.equal((await f.commands.call('camera', { action: 'overview' })).why, 'now', 'in a level the town is not there to walk in'); assert.equal((await f.commands.call('back_to_map')).ok, true);
  assert.equal((await fake({ ready: false }).commands.call('walk', { direction: 'left', distance_cm: 100 })).why, 'now');
});

test('issue 2271: one voice: what the AI wants to say the coach says; it can ask whether she speaks', async () => {
  const f = fake(); assert.equal((await f.commands.call('say', { text: ' 吸氣 ' })).ok, true); assert.deepEqual(f.log.at(-1), ['say', '吸氣']);
  assert.match((await fake({ audible: false }).commands.call('say', { text: '好' })).text, /關著/); assert.deepEqual((await f.commands.call('is_speaking')).data, { speaking: true, waiting: false });
});

test('issue 2271: REST', async () => {
  const { http, log } = fake();
  assert.match((await ask(http, 'GET', '/agent.md')).body, /^# Yoga 3D City[\s\S]*9\.9\.9/); assert.equal((await ask(http, 'GET', '/tools')).json.tools.length, REMOTE_TOOLS.length);
  assert.equal((await ask(http, 'GET', '/state?x=1')).json.data.place, 'hall'); assert.equal((await ask(http, 'GET', '/levels')).json.data[0].done, true);
  const shot = await ask(http, 'GET', '/screenshot'); assert.deepEqual([shot.status, shot.type, shot.base64, shot.body], [200, 'image/jpeg', true, 'QUJD']);
  assert.equal((await ask(http, 'POST', '/tools/speed', { rate: .5 })).status, 200); assert.deepEqual(log.at(-1), ['course', { type: 'speed', speed: .5, by: 'remote' }]);
  assert.equal((await ask(http, 'POST', '/tools/play')).status, 200, 'no arguments, no body');
  for (const [m, p, b, status] of [['POST', '/tools/speed', { rate: 9 }, 400], ['POST', '/tools/speed', '{', 400], ['POST', '/tools/nothing', {}, 404], ['GET', '/tools/play', undefined, 405], ['POST', '/state', {}, 405], ['GET', '/version.json', undefined, 404], ['GET', '/../x', undefined, 404], ['POST', '/tools/walk', { direction: 'left', distance_cm: 100 }, 409], ['GET', '/constructor', undefined, 404]]) assert.equal((await ask(http, m, p, b)).status, status, `${m} ${p}`);
});

test('issue 2271: MCP 2026-07-28: every request says its version; server/discover, the list, a call', async () => {
  const { http, log } = fake();
  const found = await modern(http, 'server/discover'); assert.equal(found.status, 200); assert.deepEqual(found.json.result.supportedVersions, [MCP_NOW]); assert.equal(found.json.result.resultType, 'complete');
  const list = await modern(http, 'tools/list'); assert.equal(list.json.result.tools.length, REMOTE_TOOLS.length); assert.equal(list.json.result.resultType, 'complete');
  const call = await modern(http, 'tools/call', { name: 'speed', arguments: { rate: 1.5 } }); assert.equal(call.json.result.isError, false); assert.equal(log.at(-1)[1].speed, 1.5);
  assert.equal((await modern(http, 'tools/call', { name: 'speed', arguments: { rate: 7 } })).json.result.isError, true, 'the AI may mend it');
  assert.deepEqual((await modern(http, 'tools/call', { name: 'screenshot' })).json.result.content, [{ type: 'image', data: 'QUJD', mimeType: 'image/jpeg' }]);
  const n = log.length;
  for (const [headers, status, code] of [[{ 'mcp-method': 'tools/call' }, 400, -32020], [{ 'mcp-protocol-version': '2025-11-25' }, 400, -32020], [{ 'mcp-protocol-version': '' }, 400, -32020]]) { const r = await modern(http, 'tools/list', {}, headers); assert.deepEqual([r.status, r.json.error.code], [status, code], JSON.stringify(headers)); }
  assert.equal((await modern(http, 'tools/call', { name: 'play' }, { 'mcp-name': 'pause' })).json.error.code, -32020); assert.equal((await modern(http, 'tools/call', { name: 'pause' }, { 'mcp-name': `=?base64?${btoa('pause')}?=` })).status, 200);
  assert.equal(log.length, n + 2, 'only the good one was done (the show asked, then the lesson)');
  const later = await ask(http, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { [PV]: '2099-01-01', [CC]: {} } } }, { 'mcp-protocol-version': '2099-01-01', 'mcp-method': 'tools/list' }); assert.deepEqual([later.status, later.json.error.code, later.json.error.data.supported], [400, -32022, [MCP_NOW]]);
  assert.deepEqual([(await modern(http, 'nothing/here')).status, (await modern(http, 'tools/call', { name: 'nothing' })).json.error.code], [404, -32602]);
});

test('issue 2271: MCP of 2025: initialize, then requests without _meta; notifications; no GET, no batch', async () => {
  const { http } = fake(), old = (method, params, version = '2025-06-18') => ask(http, 'POST', '/mcp', { jsonrpc: '2.0', id: 7, method, ...(params ? { params } : {}) }, version ? { 'mcp-protocol-version': version } : {});
  const hello = await old('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }, null); assert.equal(hello.json.result.protocolVersion, '2025-06-18'); assert.deepEqual(hello.json.result.capabilities, { tools: {} }); assert.equal(hello.json.id, 7);
  assert.equal((await old('initialize', { protocolVersion: MCP_NOW })).json.result.protocolVersion, '2025-11-25');
  const list = await old('tools/list'); assert.equal(list.json.result.tools.length, REMOTE_TOOLS.length); assert.equal(list.json.result.resultType, undefined);
  assert.equal((await old('tools/call', { name: 'pause' }, null)).json.result.isError, false, 'the first of them had no header'); assert.equal((await old('nothing')).json.error.code, -32601);
  const note = await ask(http, 'POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }); assert.deepEqual([note.status, note.body], [202, '']);
  assert.equal((await ask(http, 'GET', '/mcp')).status, 405); assert.equal((await ask(http, 'POST', '/mcp', '[]')).status, 400); assert.equal((await ask(http, 'POST', '/mcp', 'x')).json.error.code, -32700);
});

test('issue 2271: the switch: nothing without an app; off until pressed; the key is covered and is in no log', async () => {
  const els = {}, body = new Set(), make = () => { const l = {}; return { hidden: true, textContent: '', checked: false, addEventListener: (t, f) => { l[t] = f; }, fire: t => l[t]() }; };
  const document = { getElementById: id => (els[id] ??= make()), body: { classList: { toggle: (c, on) => (on ? body.add(c) : body.delete(c)) } } };
  assert.equal(setupRemoteSwitch({ document, ask: null }), null);
  const asked = [], logs = [], copied = []; let on = false;
  let agrees = false; setupRemoteSwitch({ document, consent: async () => agrees, ask: async (what, typed) => { asked.push(what); if (what === 'on') assert.equal(typed, AGREED); if (what === 'on') on = true; if (what === 'off') on = false; return { on, address: 'https://10.0.0.2:47200', key: 'SECRET' }; }, copy: async t => { copied.push(t); return true; }, onRuntime: (t, d) => logs.push([t, d]) });
  const settle = () => new Promise(r => setTimeout(r)); await settle(); assert.deepEqual(asked, ['look']); assert.equal(els['remote-toggle'].checked, false); assert.equal(els['remote-details'].hidden, true); assert.equal(body.has('remote-on'), false);
  els['remote-toggle'].checked = true; els['remote-toggle'].fire('change'); await settle(); assert.deepEqual(asked, ['look'], 'not agreed: the phone is not even asked'); assert.equal(els['remote-toggle'].checked, false);
  agrees = true; els['remote-toggle'].checked = true; els['remote-toggle'].fire('change'); await settle(); assert.equal(els['remote-details'].hidden, false); assert.ok(body.has('remote-on')); assert.doesNotMatch(els['remote-key'].textContent, /SECRET/);
  els['remote-key-show'].fire('click'); assert.equal(els['remote-key'].textContent, 'SECRET'); els['remote-copy'].fire('click'); await settle(); assert.equal(copied[0], introduction({ address: 'https://10.0.0.2:47200', key: 'SECRET' }));
  els['remote-toggle'].checked = false; els['remote-toggle'].fire('change'); await settle(); assert.equal(body.has('remote-on'), false); assert.doesNotMatch(JSON.stringify(logs), /SECRET/);
  assert.match(readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), /id="remote-details" hidden data-html2canvas-ignore/, 'not in a report\'s picture');
});

test('issue 2271: a phone on no Wi-Fi has no address: nothing to copy, and the line says why; the address is asked for again at the copy', async () => {
  const els = {}, make = () => { const l = {}; return { hidden: true, textContent: '', checked: false, disabled: false, addEventListener: (t, f) => { l[t] = f; }, fire: t => l[t]() }; };
  const document = { getElementById: id => (els[id] ??= make()), body: { classList: { toggle() {} } } }, settle = () => new Promise(r => setTimeout(r)), copied = []; let address = '';
  setupRemoteSwitch({ document, ask: async () => ({ on: true, address, key: 'K', ...(address ? {} : { problem: '手機沒有連上 Wi-Fi' }) }), copy: async t => { copied.push(t); return true; } }); await settle();
  assert.equal(els['remote-copy'].disabled, true); assert.match(els['remote-status'].textContent, /Wi-Fi/); assert.equal(els['remote-address'].textContent, '還沒有');
  els['remote-copy'].fire('click'); await settle(); assert.deepEqual(copied, [], 'the person\'s first try, 2026-12-25: 「這個沒辦法連」, an empty address was copied');
  address = 'https://192.168.1.5:47200'; els['remote-copy'].fire('click'); await settle(); await settle(); assert.equal(copied.length, 1); assert.match(copied[0], /位置：https:\/\/192\.168\.1\.5:47200\n/); assert.equal(els['remote-copy'].disabled, false);
});
test('issue 2297: an AI\'s own app is told which commands only look, and that none deletes or reaches outside', () => {
  for (const t of REMOTE_TOOLS) assert.deepEqual(t.annotations, { readOnlyHint: /^(get_|is_speaking|wait_for|how_to_play|list_|describe_screen|screenshot|camera_picture)/.test(t.name), destructiveHint: false, openWorldHint: false }, t.name);
});
test('issue 2297: the switch for the cloud: not offered, off, pairing, the code only when asked for and for its time, all logged out only at the second press; nothing secret in a log', async () => {
  const { setupCloudSwitch } = await import('../src/devices/platform/cloud-switch.js');
  const els = {}, classes = new Set(), make = () => { const l = {}; return { hidden: true, textContent: '', value: '', checked: false, disabled: false, addEventListener: (t, f) => { l[t] = f; }, fire: t => l[t]({ preventDefault() {} }) }; };
  const document = { getElementById: id => (els[id] ??= make()), body: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } } }, settle = () => new Promise(r => setTimeout(r));
  const events = {}, win = { addEventListener: (t, f) => { events[t] = f; } }, asked = [], logs = [], timers = [], copied = []; let state = { offered: false };
  assert.equal(setupCloudSwitch({ document, win, ask: null }), null);
  let agrees = false; const cloud = setupCloudSwitch({ document, win, copy: async t => { copied.push(t); return true; }, consent: async () => agrees, ask: async (what, typed) => { asked.push([what, typed]); return state; }, onRuntime: (t, d) => logs.push([t, d]), setTimer: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimer() {} });
  await settle(); assert.equal(els['cloud-control'].hidden, true, 'an App Store install shows nothing');
  state = { offered: true, on: false, paired: false, ais: [] }; await cloud.look(); assert.equal(els['cloud-control'].hidden, false); assert.equal(els['cloud-details'].hidden, true); assert.equal(classes.has('cloud-on'), false);
  els['cloud-toggle'].checked = true; els['cloud-toggle'].fire('change'); await settle(); assert.ok(!asked.some(a => a[0] === 'cloud-on'), 'not agreed'); agrees = true;
  state = { ...state, on: true }; els['cloud-toggle'].checked = true; els['cloud-toggle'].fire('change'); await settle(); assert.deepEqual(asked.at(-1), ['cloud-on', AGREED]); assert.equal(els['cloud-pairing'].hidden, false); assert.equal(els['cloud-paired'].hidden, true); assert.ok(classes.has('cloud-on'));
  document.getElementById('cloud-pair-code').value = ' abcd-2345 '; state = { ...state, paired: true, up: true }; els['cloud-pair'].fire('submit'); await settle(); assert.deepEqual(asked.at(-1), ['cloud-pair', 'abcd-2345']); assert.equal(els['cloud-pair-code'].value, ''); assert.equal(els['cloud-pairing'].hidden, true);
  state = { ...state, code: 'WXYZ6789', lasts: 300 }; events['app-cloud'](); await settle(); assert.equal(els['cloud-code-text'].textContent, '', 'not before it is asked for');
  els['cloud-code'].fire('click'); await settle(); assert.equal(els['cloud-code-text'].textContent, 'WXYZ-6789'); assert.equal(els['cloud-code-copy'].hidden, false); els['cloud-code-copy'].fire('click'); await settle(); assert.deepEqual(copied.splice(0), ['WXYZ-6789'], 'issue 2322: the code can be copied'); assert.match(els['cloud-code-copied'].textContent, /複製好了/); assert.equal(timers.at(-1)[1], 300000); timers.at(-1)[0](); await settle(); assert.equal(els['cloud-code-text'].textContent, ''); assert.equal(els['cloud-code-copy'].hidden, true); els['cloud-code-copy'].fire('click'); await settle(); assert.deepEqual(copied, [], 'its time is over: nothing to copy');
  assert.equal(els['cloud-url-copy'].disabled, true, 'the host has not said its address'); els['cloud-url-copy'].fire('click'); await settle(); assert.deepEqual(copied, []);
  state = { ...state, url: 'https://yoga.example.dev/mcp' }; events['app-cloud'](); await settle(); assert.equal(els['cloud-url'].textContent, state.url); els['cloud-url-copy'].fire('click'); await settle(); assert.deepEqual(copied, [state.url], 'the whole address, no code or key in it'); assert.match(els['cloud-url-note'].textContent, /複製好了/);
  for (const wrong of ['', 'https://', 'https://yoga.example.dev']) { state = { ...state, url: wrong }; events['app-cloud'](); await settle(); assert.equal(els['cloud-url-copy'].disabled, true, wrong); } state = { ...state, url: 'https://yoga.example.dev/mcp', up: false }; events['app-cloud'](); await settle(); assert.equal(els['cloud-url-copy'].disabled, true, 'not on the line'); state = { ...state, up: true };
  const n = asked.length; els['cloud-new-key'].fire('click'); await settle(); assert.equal(asked.length, n, 'asked once more first'); els['cloud-new-key'].fire('click'); await settle(); assert.equal(asked.at(-1)[0], 'cloud-new-key');
  state = { ...state, ais: ['Claude'] }; events['app-cloud'](); await settle(); assert.match(els['cloud-status'].textContent, /Claude/); state = { ...state, up: false, problem: '主機連不到，會自己再試。' }; events['app-cloud'](); await settle(); assert.match(els['cloud-status'].textContent, /連不到/); assert.equal(els['cloud-code'].disabled, true);
  assert.doesNotMatch(JSON.stringify(logs), /WXYZ|abcd/); assert.match(readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), /id="cloud-control"[^>]*data-html2canvas-ignore/);
});

test('issue 2297: before an outside AI is let in the person reads that everything goes to it, the camera too, and presses 「同意並開啟」; cancel and escape are no', async () => {
  const make = () => ({ setAttribute() { this.shown = true; }, removeAttribute() { this.shown = false; } }), heard = [], els = { 'ai-consent': make(), 'ai-consent-yes': make(), 'ai-consent-no': make(), 'ai-consent-title': { focus: how => heard.push(how) } }, document = { getElementById: id => els[id] };
  for (const [press, agreed] of [['ai-consent-yes', true], ['ai-consent-no', false]]) { const said = askConsent(document); assert.equal(els['ai-consent'].shown, true); assert.equal(els['ai-consent'].scrollTop, 0); assert.deepEqual(heard.pop(), { preventScroll: true }, 'issue 2305: from its title, not from its buttons'); els[press].onclick(); assert.equal(await said, agreed); assert.equal(els['ai-consent'].shown, false); }
  const said = askConsent(document); els['ai-consent'].oncancel({}); assert.equal(await said, false); assert.equal(await askConsent({ getElementById: () => null }), false, 'no words, no');
  const words = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8').match(/<dialog id="ai-consent"[\s\S]*?<\/dialog>/)[0]; const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), menu = html.slice(html.indexOf('id="practice-settings-content"')); assert.ok(html.indexOf('id="ai-consent"') > html.indexOf('class="studio"') && menu.indexOf('id="ai-consent"') > menu.indexOf('id="cloud-control"') || html.indexOf('id="ai-consent"') < html.indexOf('id="practice-settings-content"'), 'not in the menu: shut with it, it was not to be seen and held the page all the same');
  for (const w of ['所有資訊', '外部 AI', 'LLM', 'Claude', 'ChatGPT', '相機畫面', '你說的話', '姿勢', '離開這支手機', '隨時可以關掉', '同意並開啟', '取消']) assert.ok(words.includes(w), w);
});
test('issue 2297: the camera\'s picture and the 3D\'s are two commands; a camera that is off is said, never an old picture; the microphone and the app\'s AI by their own commands', async () => {
  let f = fake(); assert.deepEqual((await f.commands.call('camera_picture')).image.base64, 'TUU='); assert.equal((await ask(f.http, 'GET', '/camera')).body, 'TUU='); assert.equal((await ask(f.http, 'GET', '/screenshot')).body, 'QUJD');
  assert.equal((await ask(f.http, 'GET', '/pose')).json.data.camera, 'active'); assert.equal((await f.commands.call('get_talk', { since: 5 })).data.talk[0].since, 5); await f.commands.call('set_microphone', { on: false }); await f.commands.call('set_local_ai', { on: false }); await f.commands.call('camera_off'); assert.deepEqual(f.log, [['mic', false], ['ai', false], ['camera off']]);
  assert.match((await f.commands.call('get_context')).text, /第 1 頁，共 2 頁.*"next":"1-2"/); assert.equal((await f.commands.call('get_context', { next: 'old' })).why, 'arguments');
  f = fake({ cam: false }); assert.equal((await ask(f.http, 'GET', '/camera')).status, 409); assert.match((await f.commands.call('camera_picture')).error, /只有使用者自己能打開/); assert.equal((await f.commands.call('set_microphone', { on: true })).ok, false);
  assert.equal(pictureOf(null, {}), null); assert.equal(pictureOf({ videoWidth: 0, videoHeight: 0 }, {}), null);
});
test('issue 2297: what went on is kept only while the switch is on; a long answer comes in pages and says there is more', () => {
  let time = 1000; const d = createRemoteDiary({ now: () => time }); d.said('person', '早安'); assert.deepEqual(d.since().talk, [], 'off'); d.turn(true); d.said('person', '早安'); time = 2000; d.said('coach', '早'); d.pose({ match: 8 });
  assert.deepEqual(d.since(1000), { talk: [{ at: 2000, who: 'coach', text: '早' }], poses: [{ at: 2000, match: 8 }] }); for (let i = 0; i < 900; i++) d.said('coach', String(i)); assert.equal(d.since().talk.length, 400); d.turn(false); assert.deepEqual(d.since(), { talk: [], poses: [] }); d.turn(true); assert.deepEqual(d.since().talk, []);
  const pages = createPages({ now: () => time, size: 100 }), blocks = Array.from({ length: 9 }, (_, i) => ({ part: 'x', i, words: '字'.repeat(20) })), first = pages.first(5, blocks); let all = [...first.blocks], next = first.next, n = 1; assert.ok(first.pages > 2);
  while (next) { const p = pages.page(next); assert.equal(p.page, ++n); assert.ok(JSON.stringify(p.blocks).length <= 104); all.push(...p.blocks); next = p.next; } assert.equal(n, first.pages); assert.deepEqual(all, blocks, 'nothing left out');
  assert.equal(pages.page('9-1'), null); assert.equal(pages.page('x'), null); time += 6 * 60000; pages.first(6, []); assert.equal(pages.page(first.next), null, 'too old'); assert.ok(PAGE <= 25000);
});
test('issue 2297: what the AI turned over goes back when it is gone, also after the app was killed; what the person changed meanwhile stays', () => {
  const kept = new Map(), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) }, is = { microphone: true, 'app-ai': true }, set = (what, on) => { is[what] = on; };
  let b = createBorrowed({ storage, set }); b.turn('microphone', is.microphone, false); b.turn('app-ai', is['app-ai'], false); assert.deepEqual(is, { microphone: false, 'app-ai': false }); assert.ok(b.any);
  b = createBorrowed({ storage, set }); is['app-ai'] = true; b.giveBack(w => is[w]); assert.deepEqual(is, { microphone: true, 'app-ai': true }); assert.equal(kept.size, 0); assert.equal(b.giveBack(w => is[w]), false);
  b.turn('microphone', true, false); is.microphone = true; b.giveBack(w => is[w]); assert.equal(is.microphone, true); b.turn('microphone', true, false); b.turn('microphone', false, true); assert.equal(b.any, false, 'as it was');
  b.turn('microphone', false, true); is.microphone = false; b.giveBack(w => is[w]); assert.equal(is.microphone, false, 'the person turned it off');
});
test('issue 2389: an outside AI\'s pause between two lessons, or after a level is passed, keeps her there till it says to go on, as the spoken one does', async () => {
  const rest = { held: false, resting: true, wait() { if (!this.resting) return false; this.held = true; return true; }, goOn() { const was = this.held || this.resting; this.held = false; return was; } };
  for (const lesson of [true, false]) { const f = fake({ rest, lesson }), said = await f.commands.call('pause'); assert.equal(said.ok, true); assert.match(said.text, /停下來了/); assert.equal(rest.held, true); assert.deepEqual(f.log.filter(([w]) => w === 'course'), lesson ? [['course', { type: 'pause', by: 'remote' }]] : []); assert.equal((await f.commands.call('play')).ok, true); assert.equal(rest.held, false); }
  rest.resting = false; const on = fake({ rest }); await on.commands.call('pause'); await on.commands.call('play'); assert.deepEqual(on.log.filter(([w]) => w === 'course').map(([, a]) => a.type), ['pause', 'play'], 'in a lesson it is the lesson\'s');
});
test('issue 2439: a key that was not changed is not said to be: the one before still opens the app', async () => {
  const els = {}, make = () => { const l = {}; return { addEventListener: (t, f) => { l[t] = f; }, fire: t => l[t]() }; }, document = { getElementById: id => (els[id] ??= make()), body: { classList: { toggle() {} } } }, settle = () => new Promise(r => setTimeout(r)), key = 'a'.repeat(26); let fails = true; const asks = async what => { if (what !== 'new-key') return { on: true, address: 'http://1.2.3.4:47200', key }; if (fails) throw new Error('gone'); return { on: true, address: 'http://1.2.3.4:47200', key: 'b'.repeat(26) }; };
  const control = setupRemoteSwitch({ document, ask: asks }); await settle(); els['remote-key-new'].fire('click'); await settle(); assert.match(els['remote-status'].textContent, /沒有換成，舊的還能用/); assert.equal(control.on, true); els['remote-key-show'].fire('click'); assert.equal(els['remote-key'].textContent, key);
  fails = false; els['remote-key-new'].fire('click'); await settle(); assert.match(els['remote-status'].textContent, /換了一把 key/);
});
