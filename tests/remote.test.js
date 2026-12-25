// issue 2271: an AI works the app by REST and MCP. The commands, the guide and the answers are run here with a fake app; the native side's rules
// (the switch, the key, the Wi-Fi) are ios/Yoga2/RemoteGuard.swift (tests/remote-native.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRemoteCommands, REMOTE_TOOLS, SAY_MOST } from '../src/flow/remote-commands.js';
import { createRemoteHttp, agentGuide, MCP_NOW } from '../src/flow/remote-http.js';
import { introduction, setupRemoteSwitch } from '../src/devices/platform/remote-switch.js';
import { COACH_TOOLS, LEVEL_TOOLS } from '../src/coach/talk/coach-tools.js';

function fake({ hall = true, lesson = true, show = false, tour = false, inLevel = false, ready = true, audible = true } = {}) {
  const log = [], app = {
    ready: () => ready, state: () => ({ place: hall ? 'hall' : 'town' }), inHall: () => hall, inLesson: () => lesson, speaking: () => ({ speaking: true, waiting: false }),
    courses: () => [{ id: 'basic', name: '基本', current: true, lessons: [{ number: 1, name: '上舉' }, { number: 2, name: '側彎' }] }, { id: 'yoga1', name: '瑜伽一', current: false, lessons: [{ number: 1, name: '山式' }] }],
    levels: () => ({ tourRunning: tour, inLevel: () => inLevel, state: { done: ['a'], levels: [{ id: 'a', number: 1, name: '瑜伽館' }, { id: 'b', number: 2, name: '看房' }] }, command: s => { log.push(['level', s.name]); return show ? `表演：${s.name}` : null; } }),
    town: () => ({ active: () => !hall, api: { call: (name, args) => { log.push(['town', name, args]); return hall && name !== 'set_play_mode' && !LEVEL_TOOLS.includes(name) ? { ok: false, error: '請先離開瑜伽館' } : { ok: true, text: `做 ${name}` }; } } }),
    lesson: { start: n => log.push(['start', n]), open: (c, n) => log.push(['open', c, n]), dispatch: a => log.push(['course', a]) },
    menu: { open: () => log.push(['menu', true]), close: () => log.push(['menu', false]) }, press: id => log.push(['press', id]),
    option: () => ({ on: false, press: () => log.push(['option']) }), view: s => log.push(['view', s]), say: t => { log.push(['say', t]); return audible; }, picture: () => ({ mime: 'image/jpeg', base64: 'QUJD' }),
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
    const args = {}; for (const key of tool.inputSchema.required || []) { const p = tool.inputSchema.properties[key]; args[key] = p.enum ? p.enum[0] : p.type === 'boolean' ? true : p.type === 'string' ? '好' : p.minimum ?? 1; }
    for (const how of [{}, { hall: false, lesson: false }, { show: true, tour: true }]) { const r = await fake(how).commands.call(tool.name, args); assert.notEqual(r.why, 'failed', `${tool.name}: ${r.error}`); assert.notEqual(r.why, 'arguments', `${tool.name}: ${r.error}`); assert.notEqual(r.why, 'unknown'); }
  }
  assert.equal(new Set(REMOTE_TOOLS.map(t => t.name)).size, REMOTE_TOOLS.length); for (const t of COACH_TOOLS) assert.ok(REMOTE_TOOLS.some(r => r.name === t.name), t.name);
});

test('issue 2271: what stays closed is not in the list: camera, microphone, reports, deleting, uploading, the key', () => {
  assert.deepEqual(REMOTE_TOOLS.map(t => t.name).filter(n => /mic|report|delete|remove|upload|key|remote|photo|choose/.test(n)), []);
  assert.equal(REMOTE_TOOLS.filter(t => /camera/.test(t.name)).length, 1, 'only the 3D camera, a tool of the coach\'s');
});

test('issue 2271: arguments are checked before anything is done', async () => {
  const { commands, log } = fake();
  for (const [name, args] of [['speed', { rate: 3 }], ['seek', {}], ['seek', { seconds: 'x' }], ['walk', { direction: 'up', distance_cm: 100 }], ['walk', { direction: 'left', distance_cm: 999999 }], ['play', { a: 1 }], ['play', []], ['say', { text: ' ' }], ['say', { text: '字'.repeat(SAY_MOST + 1) }], ['set_option', { name: '__proto__', on: true }], ['start_lesson', { course: 'nothing' }], ['start_lesson', { number: 9 }]])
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
  setupRemoteSwitch({ document, ask: async what => { asked.push(what); if (what === 'on') on = true; if (what === 'off') on = false; return { on, address: 'http://10.0.0.2:47200', key: 'SECRET' }; }, copy: async t => { copied.push(t); return true; }, onRuntime: (t, d) => logs.push([t, d]) });
  const settle = () => new Promise(r => setTimeout(r)); await settle(); assert.deepEqual(asked, ['look']); assert.equal(els['remote-toggle'].checked, false); assert.equal(els['remote-details'].hidden, true); assert.equal(body.has('remote-on'), false);
  els['remote-toggle'].checked = true; els['remote-toggle'].fire('change'); await settle(); assert.equal(els['remote-details'].hidden, false); assert.ok(body.has('remote-on')); assert.doesNotMatch(els['remote-key'].textContent, /SECRET/);
  els['remote-key-show'].fire('click'); assert.equal(els['remote-key'].textContent, 'SECRET'); els['remote-copy'].fire('click'); await settle(); assert.equal(copied[0], introduction({ address: 'http://10.0.0.2:47200', key: 'SECRET' }));
  els['remote-toggle'].checked = false; els['remote-toggle'].fire('change'); await settle(); assert.equal(body.has('remote-on'), false); assert.doesNotMatch(JSON.stringify(logs), /SECRET/);
  assert.match(readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), /id="remote-details" hidden data-html2canvas-ignore/, 'not in a report\'s picture');
});

test('issue 2271: a phone on no Wi-Fi has no address: nothing to copy, and the line says why; the address is asked for again at the copy', async () => {
  const els = {}, make = () => { const l = {}; return { hidden: true, textContent: '', checked: false, disabled: false, addEventListener: (t, f) => { l[t] = f; }, fire: t => l[t]() }; };
  const document = { getElementById: id => (els[id] ??= make()), body: { classList: { toggle() {} } } }, settle = () => new Promise(r => setTimeout(r)), copied = []; let address = '';
  setupRemoteSwitch({ document, ask: async () => ({ on: true, address, key: 'K', ...(address ? {} : { problem: '手機沒有連上 Wi-Fi' }) }), copy: async t => { copied.push(t); return true; } }); await settle();
  assert.equal(els['remote-copy'].disabled, true); assert.match(els['remote-status'].textContent, /Wi-Fi/); assert.equal(els['remote-address'].textContent, '還沒有');
  els['remote-copy'].fire('click'); await settle(); assert.deepEqual(copied, [], 'the person\'s first try, 2026-12-25: 「這個沒辦法連」, an empty address was copied');
  address = 'http://192.168.1.5:47200'; els['remote-copy'].fire('click'); await settle(); await settle(); assert.equal(copied.length, 1); assert.match(copied[0], /位置：http:\/\/192\.168\.1\.5:47200\n/); assert.equal(els['remote-copy'].disabled, false);
});
