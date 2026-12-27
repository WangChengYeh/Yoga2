// English for the AI that works the app from outside (docs/REMOTE.md): the guide, the commands, the answers, what the person copies for it, course packs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, at = f => import(`../src/${f}?v=${V}`); // the very modules the app has
const L = await at('devices/language/index.js'), { BOOKS } = await at('devices/language/en/index.js'), { createRemoteCommands, REMOTE_TOOLS } = await at('flow/remote-commands.js'), { createRemoteHttp } = await at('flow/remote-http.js'), { EVENTS } = await at('flow/remote-events.js');
const { playGuide, LEVEL_WORDS } = await at('flow/remote-guide.js'), { introduction } = await at('devices/platform/remote-switch.js'), { PLACES, PLACED_PARTS, sayPlace, wrongPlace } = await at('coach/lesson/pose-places.js'), { packText } = await at('flow/pack-panel.js'), { BUILT_IN_PACKS } = await at('courses/index.js'), { readPack } = await at('courses/pack.js');
const HAN = /[\u3400-\u9fff]/, english = t => { L.learn(...BOOKS); t.after(() => L.learn(null)); }, none = (text, what) => assert.ok(!HAN.test(text), `${what}: ${String(text).match(/.{0,40}[\u3400-\u9fff].{0,30}/)?.[0]}`);
const PACK = '{"name":"山式"}', app = more => ({ ready: () => true, state: () => ({ lesson: { name: '樹式', cue: '吐氣，慢慢蹲下。' } }), packs: { get: id => (id ? { id, text: PACK } : { packs: [{ id: 'y1', name: '基本課程一' }] }) }, levels: () => null, ...more });
const get = (http, path, method = 'GET', body = '') => http.handle({ method, path, headers: {}, body });

test('issue 2839: in English an outside AI reads and is answered in English', async t => {
  english(t); const commands = createRemoteCommands(app()), http = createRemoteHttp({ commands, version: '1.2.3' });
  for (const tool of commands.list()) none(tool.description, tool.name); assert.equal(commands.list().length, REMOTE_TOOLS.length);
  const guide = (await get(http, '/agent.md')).body; none(guide, 'the guide'); for (const tool of REMOTE_TOOLS) assert.ok(guide.includes(`| \`${tool.name}\` | `), tool.name); assert.match(guide, /\n {2}- `GET \/agent\.md`/, 'a list in a list');
  for (const own of [true, false]) none(L.trLines(playGuide({ own, levels: Object.keys(LEVEL_WORDS).map((id, i) => ({ id, number: i + 1, name: '瑜伽館' })) })), 'how to play');
  const hello = JSON.parse((await get(http, '/mcp', 'POST', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }))).body).result; none(hello.instructions, 'the first words'); assert.match(hello.instructions, /pause first and ask them to rest/);
  assert.deepEqual(JSON.parse((await get(http, '/state')).body).data, { lesson: { name: 'Tree Pose', cue: 'Exhale, and squat down slowly.' } });
  for (const [name, args] of [['nope', {}], ['walk', {}], ['walk', { direction: 'up', distance_cm: 50 }], ['walk', { direction: 'left', distance_cm: 1 }], ['start_tour', {}], ['do_steps', { steps: [{ name: 'nope' }] }]]) { const r = await commands.call(name, args); assert.equal(r.ok, false); none(r.error, name); }
  none(JSON.stringify(L.trAll(EVENTS)), 'the events'); none((await get(http, '/nowhere')).body, 'no such address');
});

test('issue 2839: a pack is given as the person wrote it; in Chinese nothing of an answer changes', async t => {
  const zh = createRemoteCommands(app()); assert.deepEqual(zh.list().map(x => x.description), REMOTE_TOOLS.map(x => x.description)); assert.equal((await zh.call('get_state')).data.lesson.name, '樹式');
  english(t); const commands = createRemoteCommands(app()); assert.equal((await commands.call('get_course_pack', { pack: 'mine' })).data.text, PACK); assert.equal((await commands.call('get_course_pack', {})).data.packs[0].name, 'Basics 1');
});

test('issue 2839: what the person copies for an AI: every command stays letter for letter', t => {
  const about = { address: 'https://192.168.1.5:8443', network: 'https://192.168.1.9:8443', key: 'a.b  c', certificate: '-----BEGIN  X-----\nab  cd\n-----END X-----' }, commands = text => text.split('\n').filter(l => /^(?:claude|cat|NODE|\$env|-----|ab|END|'@|@')/.test(l));
  for (const win of [{}, { __yoga2App: 'windows', navigator: {} }, { __yoga2App: 'mac', navigator: {} }]) { const zh = introduction(about, win); L.learn(...BOOKS); const en = introduction(about, win); L.learn(null); none(en, 'the introduction'); assert.ok(commands(zh).length >= 6); assert.deepEqual(commands(en), commands(zh)); assert.match(en, /Authorization: Bearer/); assert.match(en, /don’t turn off certificate checks/); }
  t.after(() => L.learn(null));
});

test('issue 2839: the coach\'s arms, legs, waist and head put in a place, in words', t => {
  english(t); for (const part of PLACED_PARTS) for (const to of Object.keys(PLACES[part.replace(/^(?:left|right|both)_/, '').replace(/s$/, '')])) { const said = L.tr(`好，教練的${sayPlace({ part, to })}。這個姿勢改了 2 步。`); none(said, `${part} ${to}`); assert.match(said, /^Okay\. The coach’s .+\. This pose has been changed by 2 steps\.$/); }
  assert.equal(sayPlace({ part: 'left_arm', to: 'up' }), 'left arm straight up'); none(L.tr(wrongPlace({ part: 'left_arm', to: 'x' })), 'wrong place'); none(L.tr(wrongPlace({ part: 'x', to: 'up' })), 'wrong part');
});

test('issue 2839: the template of a course pack is English, guide and all, and can be put in again; an English line has room for as much as a Chinese one', t => {
  const zh = packText(BUILT_IN_PACKS[0].id); assert.equal(zh, `${JSON.stringify(BUILT_IN_PACKS[0], null, 2)}\n`);
  english(t); const en = packText(BUILT_IN_PACKS[0].id); none(en, 'the template'); const pack = readPack(en); assert.equal(pack.courses.length, BUILT_IN_PACKS[0].courses.length); assert.ok(JSON.parse(en).Guide.poses.length > 1000);
  const long = JSON.parse(en); long.lessons[0].steps[0].say = 'a'.repeat(101); assert.throws(() => readPack(long), /最多 100 個字/); long.lessons[0].steps[0].say = '字'.repeat(21); assert.throws(() => readPack(long), /最多 20 個字/);
});
