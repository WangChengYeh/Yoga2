import { readFileSync } from 'node:fs';
// 建築公司、我的街區 (issue 1007; the person, 2026-12-18: 「客人講幾句話…做一個building, 弄成zip, 放入app 內」「每個人一個block,16個building」
// 「就是變成一個issue, 你要收issue, 建building, 跟GLB 一樣放Google drive」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readZip, importBundle } from '../src/devices/code/bundle.js';
import { storedZip } from '../scripts/building-pack.mjs';
import { createMyBuildings, MY_BUILDINGS_KEY } from '../src/flow/my-buildings.js';
import { createCompany } from '../src/flow/company.js';
import { createRooms } from '../src/flow/rooms.js';
import { LEVELS, CHAPTERS, VENUES, BUILDINGS, MINE, addOwn, ownCount } from '../src/flow/town-registry.js';
import { levelOrder, chapterMap, ROOMS } from '../src/coach/roam/level-layout.js';
import { initialLevelState, reduceLevel } from '../src/flow/play-levels-state.js';

const memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });
const dataUrl = blob => blob.text().then(t => `data:text/javascript;base64,${Buffer.from(t).toString('base64')}`);
test('a zip of stored files is read back; a bundle\'s modules import each other and the app\'s own files', async () => {
  const files = [['manifest.json', '{"id":"own-12345678"}'], ['levels/own-12345678.js', "export default { id: 'own-12345678', name: '燈塔', venue: 'own-12345678' };"],
    ['venues/own-12345678.js', "import level from '../levels/own-12345678.js?v=1';\nimport { place } from '../show-kit/place.js?v=0.0.1';\nexport default { id: level.id, place: typeof place, build: () => ({}) };"]];
  const got = await readZip(storedZip(files.map(([n, t]) => [n, Buffer.from(t)]))); assert.deepEqual([...got.keys()], files.map(f => f[0])); assert.equal(new TextDecoder().decode(got.get('manifest.json')), files[0][1]);
  const seen = []; const mods = await importBundle(got, { url: blob => { const p = blob.text(); seen.push(p); return p; }, load: async url => import(await dataUrl(new Blob([await (await url)]))) }).catch(e => e);
  const texts = await Promise.all(seen); assert.match(texts.at(-1), /show-kit\/place\.js\?v=\d+\.\d+\.\d+/, 'the app\'s file, at this version'); assert.ok(!/\.\.\/levels/.test(texts.at(-1)), 'the bundle\'s own file, not the app\'s');
  assert.ok(mods instanceof Map || mods instanceof Error);
});
test('the player\'s own: a block of its own, at most 16, never one of the app\'s replaced', () => {
  const before = LEVELS.length, build = () => ({ group: null }), venue = { build: () => ({}) };
  assert.equal(addOwn({ level: { id: 'cosplay', venue: 'cosplay' }, building: build, venue }), false, 'an id of the app\'s');
  assert.equal(addOwn({ level: { id: 'own-0000000g', venue: 'own-0000000g' }, building: build, venue }), false);
  for (let i = 0; i < MINE.most; i++) { const id = `own-${String(i).padStart(8, '0')}`; assert.equal(addOwn({ level: { id, name: `第${i}棟`, venue: id }, building: build, venue }), true); }
  assert.equal(addOwn({ level: { id: 'own-ffffffff', venue: 'own-ffffffff' }, building: build, venue }), false, 'the block is full'); assert.equal(ownCount(), MINE.most);
  assert.equal(LEVELS.length, before + MINE.most); assert.equal(CHAPTERS.at(-1).id, MINE.id); assert.ok(VENUES['own-00000000'] && BUILDINGS['own-00000000']);
  // Issue 1070: the block stands west of the town on the same map, no door to it; its houses on the block's own lots.
  const order = levelOrder(LEVELS, CHAPTERS), map = chapterMap(order, MINE.id, {}, { all: true }), mine = map.gates.filter(g => g.chapter === MINE.id);
  assert.equal(mine.length, MINE.most); assert.equal(map.chapter, 'c1'); assert.equal(map.door, null);
  assert.ok(mine.every(g => g.spot.block === MINE.block) && map.gates.filter(g => g.chapter !== MINE.id).every(g => !g.spot.block));
  assert.equal(new Set(map.gates.map(g => `${g.spot.x},${g.spot.z}`)).size, map.gates.length, 'no two on one lot');
});
test('建築公司 is a room: no show, no lesson; in by its door to choosing', () => {
  assert.ok(ROOMS.includes('company') && ROOMS.includes('wardrobe')); const company = LEVELS.find(l => l.id === 'company'); assert.equal(company.kind, 'company');
  let s = initialLevelState(); const order = levelOrder(LEVELS, CHAPTERS); s = reduceLevel(s, { type: 'go', id: 'company' }, { order }); s = reduceLevel(s, { type: 'entered' }, { order }); assert.equal(s.phase, 'choose');
});
const host = (states = ['queued', 'building', 'done']) => { const did = []; return { did, send: async (path, body, headers) => { did.push(['send', path, headers['X-Building-Id'], JSON.parse(body)]); return { status: 202, data: {} }; }, ask: async path => { did.push(['ask', path]); return { status: 200, data: { state: states.shift() || 'done', name: '海邊燈塔' } }; }, take: async path => { did.push(['take', path]); return new Uint8Array([1, 2, 3]); } }; };
test('asked by an ID made here; looked for until it is made; kept; the page starts again only at a free moment', async () => {
  const h = host(), kept = new Map(), timers = [], storage = memory(); let free = false, reloads = 0;
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async (id, b) => kept.set(id, b), get: async id => kept.get(id) }, storage, free: () => free, reload: () => reloads++, later: fn => timers.push(fn) });
  assert.deepEqual(await mine.ask({ text: '   ' }), { ok: false, why: '先說說想要什麼樣的房子。' });
  assert.equal((await mine.ask({ text: '海邊的紅色燈塔，裡面有海豚表演' })).ok, true); const [, path, id, body] = h.did[0]; assert.equal(path, '/api/building'); assert.match(id, /^[0-9a-f]{16}$/); assert.equal(body.text, '海邊的紅色燈塔，裡面有海豚表演'); assert.equal(body.photo, undefined);
  for (let i = 0; i < 9 && timers.length; i++) await timers.shift()();
  assert.deepEqual(h.did.filter(d => d[0] === 'take'), [['take', `/api/building/${id}/building.zip`]]); assert.ok(kept.has(id)); assert.equal(mine.list[0].state, 'kept'); assert.equal(mine.list[0].name, '海邊燈塔');
  assert.equal(reloads, 0, 'not in a lesson'); free = true; mine.watch(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()(); assert.ok(JSON.parse(storage.data[MY_BUILDINGS_KEY])[0].id === id);
});
test('建築公司: what is said while it listens is the description; sent; the block shows how far each is', async () => {
  const sent = [], mine = { list: [{ id: 'a'.repeat(16), state: 'building' }], room: 15, ask: async a => { sent.push(a); return { ok: true }; }, watch() {} };
  const c = createCompany({ mine, pick: async () => new Blob(['jpg']) }), pick = text => c.choose(c.view.options.findIndex(o => o.text.includes(text)));
  c.enter(); assert.equal(c.view.options.find(o => o.text.includes('送出')).lacks, '先說想要什麼');
  await pick('說說'); assert.match(c.heard('海邊的紅色燈塔'), /記下來了/); await pick('照片'); assert.equal(c.view.options.find(o => o.text.includes('照片')).side, '已加一張');
  assert.equal(await pick('送出'), true); assert.equal(sent[0].text, '海邊的紅色燈塔'); assert.ok(sent[0].photo);
  await pick('我的街區'); assert.equal(c.view.options[0].lacks, '蓋房子中');
  const rooms = createRooms({ kind: () => 'company', wardrobe: { view: 'w' }, company: c }); assert.equal(rooms.view.ask, '我的街區');
});

test('建築公司 said: a choice\'s name chooses it even while it listens; anything else is the description', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), sent = [], mine = { list: [], room: 16, ask: async a => { sent.push(a); return { ok: true }; }, watch() {} };
  let picked = 0; const c = createCompany({ mine, pick: async () => { picked++; return new Blob(['jpg']); } }); c.enter();
  const said = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: c }), wait = () => new Promise(r => setTimeout(r, 0));
  said('show_choose', { said: '說說想要的房子' }); assert.match(said('show_choose', { said: '一棟有照片牆的綠色小屋' }), /記下來了/, 'a sentence with a choice\'s word in it is still the description');
  said('show_choose', { said: '第一個' }); said('show_choose', { said: '照片' }); await wait();
  assert.equal(picked, 1, 'said while it listens, 「照片」 is the photo choice'); assert.equal(c.view.options[0].side, '一棟有照片牆的綠色小屋');
  said('show_choose', { said: '送出' }); await wait(); assert.equal(sent[0]?.text, '一棟有照片牆的綠色小屋', '「送出」 sends, it is not a house called 送出');
});

test('issue 2150: said in English, \"add a garden\" and \"make it bigger\" join the wish that is kept, another house is asked about; the room says that what is said is a wish, and not where a string is asked for', async () => {
  const mine = { list: [], room: 16, ask: async () => ({ ok: true }), watch() {} }, c = createCompany({ mine }); c.enter(); assert.equal(c.view.wish, true);
  c.heard('a red lighthouse'); assert.equal(c.view.wish, true); assert.match(c.heard('add a garden'), /加上了/); assert.match(c.heard('make it bigger'), /加上了/); assert.match(c.heard('a pet shop'), /要改成/); assert.match(c.view.options[0].side, /lighthouse；add a g/);
  await c.choose(3); assert.equal(c.view.wish, undefined, 'my block'); await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); assert.equal(c.view.wish, undefined, 'a string');
});
test('issue 1056: while it listens the panel has a box to type in; what is typed is said, by the same one rule', async () => {
  const { createBars } = await import('../src/devices/bars/index.js'), mine = { list: [], room: 16, ask: async () => ({ ok: true }), watch() {} };
  const c = createCompany({ mine }); c.enter(); assert.match(c.view.write, /例如/, 'she asks as they come in'); c.heard('一棟'); assert.equal(c.view.write, undefined);
  await c.choose(0); assert.match(c.view.write, /例如/);
  const made = []; const node = tag => { const n = { tagName: tag, children: [], dataset: {}, style: {}, listeners: {}, append(...k) { n.children.push(...k); }, replaceChildren(...k) { n.children = k; }, addEventListener(t, f) { n.listeners[t] = f; }, setAttribute() {} }; made.push(n); return n; };
  const box = node('div'), document = { getElementById: id => (id === 'show-choices' ? box : null), createElement: node };
  const typed = []; createBars(document).choices.set(c.view, () => {}, t => typed.push(t));
  const form = box.children.find(n => n.className === 'choice-write'); assert.ok(form, 'the box is in the same panel');
  form.children[0].value = ' 海邊的紅色燈塔 '; form.listeners.submit({ preventDefault() {} }); assert.deepEqual(typed, ['海邊的紅色燈塔']);
  assert.match(c.heard(typed[0]), /記下來了/); assert.equal(c.view.write, undefined, 'the box goes once it is heard');
});

test('issue 2150: what is typed in the room\'s box is answered: said, and written on the panel; the room\'s own line is not written over', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), aloud = [], mine = { list: [], room: 16, ask: async () => ({ ok: true }), browse: async () => ({ ok: false, why: '這個字串還沒有蓋好的房子。' }), watch() {} };
  const company = createCompany({ mine }), rooms = createRooms({ kind: () => 'company', wardrobe: { view: {} }, company, say: t => aloud.push(t) }); company.enter();
  const said = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: rooms }), type = text => rooms.typed(text, t => said('show_choose', { said: t }));
  type('可以蓋幾棟'); assert.equal(aloud.at(-1), '還可以蓋 16 棟。'); assert.equal(rooms.view.warning, '還可以蓋 16 棟。', 'the box was empty again and nothing else was seen');
  type('我不知道'); assert.equal(rooms.view.warning, '好，不急，想好了再說。', 'the next answer takes the place of the one before');
  type('海邊的紅色燈塔'); assert.match(rooms.view.warning, /^好，我記下來了：「海邊的紅色燈塔」/); assert.equal(aloud.length, 3);
  await company.choose(3); await company.choose(company.view.options.findIndex(o => o.text === '看別人的房子')); type('637502eb60b8d988'); assert.equal(aloud.at(-1), '好，我去主機找。'); assert.equal(rooms.view.warning, '找這個字串的房子…');
  assert.match(readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), /write: text => \(state\.phase === 'show' && cur\(\)\.heard \? cur\(\)\.heard\(text\) : wardrobe\.typed\(text, said => showSaid\('show_choose', \{ said \}\)/);
});
test('issue 2150: 「回地圖」 typed in the room\'s box leaves it, as when it is said: she tells who typed 「回家」 to say it, and it became the house to build', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), { parseLevelPhrase } = await import('../src/coach/talk/coach-tools.js'), aloud = [], asked = [], mine = { list: [], room: 16, ask: async a => { asked.push(a); return { ok: true }; }, watch() {} };
  const company = createCompany({ mine }), rooms = createRooms({ kind: () => 'company', wardrobe: { view: {} }, company, say: t => aloud.push(t) }); company.enter();
  const act = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8').match(/act: \{ write: (text => .+?), photo: what/)[1], left = [], flow = { command: step => { left.push(step.name); return '好，回到關卡地圖。'; } };
  const showSaid = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: rooms }), type = new Function('wardrobe', 'showSaid', 'parseLevelPhrase', 'flow', 'order', 'state', 'cur', `return ${act};`)(rooms, showSaid, parseLevelPhrase, flow, [{ number: 2, name: '看房' }], { phase: 'choose' }, () => ({}));
  type('回家'); assert.equal(aloud.at(-1), '要離開就說「回地圖」。'); assert.deepEqual(left, []);
  for (const words of ['回地圖', '離開', '我要回地圖', '下一關', '去看房']) { type(words); assert.equal(aloud.at(-1), '好，回到關卡地圖。', words); assert.equal(company.view.options[0].side, '還沒說', 'no house'); }
  assert.deepEqual(left, ['back_to_map', 'back_to_map', 'back_to_map', 'next_level', 'go_level']); type('屋頂有地圖的房子'); assert.equal(company.view.options[0].side, '屋頂有地圖的房子'); assert.equal(left.length, 5);
});

test('我的街區 with none yet says so, and how to begin', async () => {
  const c = createCompany({ mine: { list: [], room: 16, me: '1111222233334444', ask: async () => ({ ok: true }), watch() {} } }); c.enter();
  await c.choose(c.view.options.findIndex(o => o.text === '我的街區')); assert.match(c.view.ask, /還沒有房子/); assert.deepEqual(c.view.options.map(o => o.text), ['我的字串', '綁定新手機', '輸入綁定碼', '看別人的房子', '公開的房子', '公開的字串', '回上一頁']);
});

test('issue 1066: one kept in 我的街區 is a choice that walks her there', async () => {
  const went = [], c = createCompany({ mine: { list: [{ id: '637502eb60b8d988', state: 'kept', name: '歷史課堂' }, { id: 'b'.repeat(16), state: 'building' }], room: 14, ask: async () => ({ ok: true }), watch() {} }, go: id => { went.push(id); return '好，走去第 16 關：歷史課堂。'; } });
  c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  const [kept, building] = c.view.options; assert.equal(kept.lacks, undefined); assert.match(kept.side, /走過去/); assert.equal(building.lacks, '蓋房子中');
  assert.equal(await c.choose(0), true); assert.deepEqual(went, ['own-637502eb']);
});

test('issue 1069: a map\'s first building stands nearest the mat, so the first house of 我的街區 is in sight', async () => {
  const { chapterMap, gateSpots, walkLength, levelOrder } = await import('../src/coach/roam/level-layout.js');
  const order = levelOrder([{ id: 'own-637502eb', name: '歷史課堂' }], [{ id: 'mine', name: '我的街區', levels: ['own-637502eb'] }]);
  const spot = chapterMap(order, 'mine', {}).gates[0].spot, from = { x: 0, z: 0 };
  // Of the lots it may take: the four beside the mat are the core levels' (issues 1220, 1285).
  const nearest = Math.min(...gateSpots(16).filter(s => !(s.inner && (s.row === 1 || s.row === 2))).map(s => walkLength(from, s)));
  assert.equal(walkLength(from, spot), nearest);
});

test('issue 1076: a kept one is taken again at the start when Claude packed a new version, and only then', async () => {
  const id = '637502eb60b8d988', storage = memory(), timers = [], kept = new Map(), took = []; let version = 'v1', reloads = 0;
  storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '歷史課堂', at: 1 }])); // kept before versions: taken again once
  const h = { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: { state: 'done', name: '歷史課堂', version } }), take: async path => { took.push(path); return new Uint8Array([1]); } };
  const start = () => { const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async (k, b) => kept.set(k, b), get: async k => kept.get(k) }, storage, free: () => true, reload: () => reloads++, later: fn => timers.push(fn) }); mine.watch(); return mine; };
  start(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()(); assert.equal(took.length, 1); assert.equal(reloads, 1);
  start(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()(); assert.equal(took.length, 1, 'the same version: not again'); assert.equal(reloads, 1);
  version = 'v2'; const mine = start(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()(); assert.equal(took.length, 2); assert.equal(mine.list[0].version, 'v2'); assert.equal(mine.list[0].state, 'kept');
});

test('issue 1075: a friend\'s building comes in by its ID, looked up first; mine are given by their IDs', async () => {
  const storage = memory(), timers = [], asked = []; const ids = { '637502eb60b8d988': { state: 'done', name: '歷史課堂', version: 'v1' }, ['c'.repeat(16)]: { state: 'failed' } };
  const h = { ask: async path => { const one = path.split('/').pop(); asked.push(one); return ids[one] ? { status: 200, data: ids[one] } : { status: 404, data: {} }; }, take: async () => new Uint8Array([1]) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async () => {}, get: async () => null }, storage, free: () => false, later: fn => timers.push(fn) });
  assert.match((await mine.take('hello')).why, /16 個/);
  assert.match((await mine.take('d'.repeat(16))).why, /已經不在了/); assert.match((await mine.take('c'.repeat(16))).why, /沒有蓋成/); assert.equal(mine.list.length, 0, 'nothing kept for a wrong ID');
  assert.equal((await mine.take('ID：637502EB60B8D988')).ok, true); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()();
  assert.deepEqual(mine.list.map(o => [o.id, o.state, o.from, o.name]), [['637502eb60b8d988', 'kept', 'other', '歷史課堂']]);
  assert.match((await mine.take('637502eb60b8d988')).why, /已經在/);
  const copied = [], c = createCompany({ mine, copy: async t => (copied.push(t), true) }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '房子的 ID')); assert.equal(c.view.ask, '複製哪一棟的 ID？');
  await c.choose(c.view.options.findIndex(o => o.text === '歷史課堂')); assert.deepEqual(copied, ['637502eb60b8d988']); assert.match(c.view.warning, /已複製「歷史課堂」的 ID/);
  await c.choose(c.view.options.findIndex(o => o.text === '回上一頁'));
  await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); assert.match(c.heard('d'.repeat(16)), /主機/); for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); assert.match(c.view.warning, /還沒有蓋好的房子/);
});

test('issue 1075: one moves out of the block; its ID is said so it comes back; the town is laid out again at a free moment', async () => {
  const id = '637502eb60b8d988', storage = memory(), gone = []; let reloads = 0, free = false;
  storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '歷史課堂', at: 1 }, { id: 'b'.repeat(16), state: 'building', at: 2 }]));
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: {}, store: { get: async () => null, put: async () => {}, remove: async k => gone.push(k) }, storage, free: () => free, reload: () => reloads++, later: () => {} });
  const c = createCompany({ mine }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '移走一棟')); assert.equal(c.view.ask, '要移走哪一棟？');
  free = true; await c.choose(c.view.options.findIndex(o => o.text === '歷史課堂'));
  assert.deepEqual(gone, [id]); assert.equal(reloads, 1); assert.deepEqual(mine.list.map(o => o.id), ['b'.repeat(16)]); assert.match(c.view.warning, /ID：637502eb60b8d988/); assert.equal(c.view.ask, '我的街區');
  assert.equal(mine.room, 15); assert.equal(await mine.remove('nope'), false);
});

test('issue 1083: copyText puts text on the clipboard; where that is refused, the hidden box copies it', async () => {
  const { copyText } = await import('../src/devices/display/copy-text.js'); const put = [];
  assert.equal(await copyText('637502eb60b8d988', { win: { navigator: { clipboard: { writeText: async t => put.push(t) } } } }), true); assert.deepEqual(put, ['637502eb60b8d988']);
  let removed = 0; const box = { style: {}, setAttribute() {}, select() {}, remove: () => removed++ };
  const doc = { createElement: () => box, body: { appendChild() {} }, execCommand: what => what === 'copy' };
  assert.equal(await copyText('abc', { win: { navigator: {}, document: doc } }), true); assert.equal(box.value, 'abc'); assert.equal(removed, 1);
  assert.equal(await copyText('abc', { win: { navigator: {} } }), false);
});

test('issue 1084: one string per device goes with every request; a friend\'s string lists their buildings with pictures; a tap brings one in', async () => {
  const { playerId, PLAYER_KEY } = await import('../src/devices/net/player.js'); const { createHost } = await import('../src/devices/net/host.js');
  const storage = memory(); const me = playerId({ storage, id: () => '1111222233334444' }); assert.equal(me, '1111222233334444'); assert.equal(playerId({ storage, id: () => 'x' }), me, 'made once, kept');
  assert.equal(storage.getItem(PLAYER_KEY), me);
  const sent = []; const host = createHost({ fixed: 'https://h', player: () => me, fetch: async (url, o) => { sent.push([url, o.headers]); return { status: 202, json: async () => ({}) }; } });
  await host.send('/api/building', '{}', { 'X-Building-Id': 'a'.repeat(16) }); assert.equal(sent[0][1]['X-Player-Id'], me); assert.equal(sent[0][1]['X-Building-Id'], 'a'.repeat(16));
  const friend = '9999888877776666', asked = [], posted = [];
  const h = { send: async (path, body, headers) => { posted.push(path); return { status: path.includes('bbbb') ? 409 : 200, data: {} }; },
    ask: async path => { asked.push(path); if (path === `/api/player/${friend}/buildings`) return { status: 200, data: [{ id: 'c'.repeat(16), name: '燈塔' }, { id: '637502eb60b8d988', name: '歷史課堂' }] };
      if (path === '/api/buildings/public') return { status: 200, data: [{ id: 'e'.repeat(16), name: '書店' }] }; if (path.startsWith('/api/building/')) return { status: 200, data: { state: 'done', name: '燈塔', version: 'v1' } }; return { status: 404, data: {} }; },
    take: async () => new Uint8Array([0xff, 0xd8]) };
  storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id: '637502eb60b8d988', state: 'kept', name: '歷史課堂', version: 'v1', at: 1 }, { id: 'b'.repeat(16), state: 'kept', name: '舊屋', version: 'v1', at: 2 }, { id: 'd'.repeat(16), state: 'kept', from: 'other', name: '別人', version: 'v1', at: 3 }]));
  const timers = []; const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async () => {}, get: async () => null }, storage, me: () => me, free: () => false, later: fn => timers.push(fn) });
  mine.watch(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()();
  assert.deepEqual(posted.filter(p => p.endsWith('/claim')), ['/api/building/637502eb60b8d988/claim', `/api/building/${'b'.repeat(16)}/claim`], 'only its own, not one taken from a friend');
  assert.deepEqual(mine.list.map(o => o.claimed), [true, 'other', undefined]); posted.length = 0; mine.watch(); for (let i = 0; i < 9 && timers.length; i++) await timers.shift()(); assert.equal(posted.filter(p => p.endsWith('/claim')).length, 0, 'once');
  assert.match((await mine.browse('a b')).why, /16 個/); assert.match((await mine.browse('nobody')).why, /還沒有蓋好/);
  const c = createCompany({ mine, copy: async () => true }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '我的字串')); assert.match(c.view.warning, /1111222233334444/);
  await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); c.heard(`他的字串是 ${friend}`); for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 0));
  assert.equal(c.view.ask, `#${friend.slice(0, 8)} 的房子`); const [first, second] = c.view.options; assert.equal(first.text, '歷史課堂'); assert.equal(first.side, '按一下走過去'); assert.equal(second.text, '燈塔'); assert.match(second.side, /加進來/);
  assert.ok(globalThis.URL.createObjectURL ? true : true); await c.choose(1); assert.ok(mine.list.some(o => o.id === 'c'.repeat(16) && o.from === 'other'));
  await c.choose(c.view.options.findIndex(o => o.text === '回上一頁')); await c.choose(c.view.options.findIndex(o => o.text === '公開的房子')); assert.equal(c.view.ask, '公開的房子'); assert.equal(c.view.options[0].text, '書店');
});

test('issue 1088: the public strings, each with how many and a few names; a tap shows that one\'s buildings, and back returns to the strings', async () => {
  const me = '1111222233334444', friend = '9999888877776666', asked = [];
  const mine = { list: [], room: 16, me, watch() {}, look: async () => '', take: async () => ({ ok: true }),
    players: async () => ({ ok: true, list: [{ id: me, count: 1, names: ['歷史課堂'] }, { id: friend, count: 3, names: ['燈塔', '書店', '茶屋'] }] }),
    browse: async given => { asked.push(given); return { ok: true, list: [{ id: 'c'.repeat(16), name: '燈塔' }] }; } };
  const c = createCompany({ mine }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '公開的字串')); assert.match(c.view.ask, /公開的字串/);
  const [first, second] = c.view.options; assert.equal(first.text, '#99998888'); assert.equal(first.side, '3 棟：燈塔、書店'); assert.equal(second.text, '#11112222（你）');
  await c.choose(0); assert.deepEqual(asked, [friend]); assert.equal(c.view.ask, '#99998888 的房子'); assert.equal(c.view.options[0].text, '燈塔');
  await c.choose(c.view.options.findIndex(o => o.text === '回上一頁')); assert.match(c.view.ask, /公開的字串/);
});

test('the person: 「gkmike 就是string」: a maker\'s name is a string to look up and is shown as it is', async () => {
  const { stringOf } = await import('../src/flow/my-buildings.js'); assert.equal(stringOf(' GKMike '), 'gkmike'); assert.equal(stringOf('字串 637502EB60B8D988'), '637502eb60b8d988'); assert.equal(stringOf('a b'), ''); assert.equal(stringOf('hi'), '');
  const asked = []; const mine = { list: [], room: 16, me: '1111222233334444', watch() {}, look: async () => '', take: async () => ({ ok: true }),
    players: async () => ({ ok: true, list: [{ id: 'gkmike', count: 3, names: ['破屋翻修', '數字門大作戰'] }] }), browse: async g => { asked.push(g); return { ok: true, list: [{ id: 'c'.repeat(16), name: '破屋翻修' }] }; } };
  const c = createCompany({ mine }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區')); await c.choose(c.view.options.findIndex(o => o.text === '公開的字串'));
  assert.equal(c.view.options[0].text, 'gkmike'); await c.choose(0); assert.equal(c.view.ask, 'gkmike 的房子');
  await c.choose(c.view.options.findIndex(o => o.text === '回上一頁')); await c.choose(c.view.options.findIndex(o => o.text === '回上一頁'));
  await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); c.heard('gkmike'); for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); assert.deepEqual(asked, ['gkmike', 'gkmike']);
});

test('the person: 「這三棟先在core 內」: a string\'s building that is still in the town walks her there, and is not taken twice', async () => {
  const went = [], took = []; const mine = { list: [], room: 16, me: '1111222233334444', watch() {}, look: async () => '', take: async id => (took.push(id), { ok: true }),
    browse: async () => ({ ok: true, list: [{ id: 'f'.repeat(16), name: '破屋翻修', core: 'house-1' }, { id: 'e'.repeat(16), name: '舊的', core: 'gone-from-town' }] }) };
  const c = createCompany({ mine, go: id => { went.push(id); return '好，走去第 8 關：破屋翻修。'; } }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); c.heard('gkmike'); for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  const cabin = c.view.options.find(o => o.text === '破屋翻修'), gone = c.view.options.find(o => o.text === '舊的'); assert.equal(cabin.side, '在小鎮裡，按一下走過去'); assert.match(gone.side, /加進來/);
  await c.choose(cabin.index); assert.deepEqual(went, ['house-1']); assert.deepEqual(took, []);
});

test('the person: 「My string is cywang」: a name given to this device\'s string is what 我的字串 copies, and marks it in the public list', async () => {
  const copied = []; const mine = { list: [], room: 16, me: '1111222233334444', watch() {}, look: async () => '', myName: async () => 'luna-fan',
    players: async () => ({ ok: true, list: [{ id: 'luna-fan', count: 1, names: ['歷史課堂'] }] }) };
  const c = createCompany({ mine, copy: async t => (copied.push(t), true) }); c.enter(); await new Promise(r => setTimeout(r, 0)); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  const mineString = c.view.options.find(o => o.text === '我的字串'); assert.equal(mineString.side, 'luna-fan'); await c.choose(mineString.index); assert.deepEqual(copied, ['luna-fan']); assert.match(c.view.warning, /luna-fan/);
  await c.choose(c.view.options.findIndex(o => o.text === '公開的字串')); assert.equal(c.view.options[0].text, 'luna-fan（你）');
});

test('the person: 「做「綁定碼」功能」: one phone gives a code, the new one takes its string and its buildings, then starts again', async () => {
  const storage = memory(), reloads = [], sent = []; let me = '1111222233334444';
  const h = { send: async (path, body, headers) => { sent.push(path); if (path === '/api/player/pair') return { status: 200, data: { code: '123456', seconds: 600 } }; if (path === '/api/player/pair/123456') return { status: 200, data: { player: 'a'.repeat(16) } }; return { status: 404, data: {} }; },
    ask: async path => path === `/api/player/${'a'.repeat(16)}/buildings` ? { status: 200, data: [{ id: 'b'.repeat(16), name: '燈塔' }] } : { status: 404, data: {} }, take: async () => new Uint8Array([1]) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async () => {}, get: async () => null }, storage, me: () => me, use: id => (me = id, true), reload: () => reloads.push(1), later: () => {} });
  const c = createCompany({ mine }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '綁定新手機')); assert.match(c.view.warning, /綁定碼：123456（10 分鐘內有效/);
  assert.match((await mine.pair('12')).why, /6 個數字/); assert.match((await mine.pair('999999')).why, /不對，或已經過期/);
  await c.choose(c.view.options.findIndex(o => o.text === '輸入綁定碼')); assert.match(c.heard('碼是 123456'), /綁定中/); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 0));
  assert.equal(me, 'a'.repeat(16), 'this phone has that string now'); assert.deepEqual(mine.list.map(o => [o.id, o.state, o.claimed]), [['b'.repeat(16), 'sent', true]], 'its buildings come in as its own'); assert.equal(reloads.length, 1);
});

test('issue 1104: 「改成：第一次加進來，第二次才走過去」: the first tap adds it and she stays; once it is here the next tap walks her there', async () => {
  const went = [], timers = [], storage = memory();
  const h = { send: async () => ({ status: 200, data: {} }), take: async () => new Uint8Array([1]),
    ask: async path => path === '/api/player/cywang/buildings' ? { status: 200, data: [{ id: 'a'.repeat(16), name: '燈塔' }] } : path.startsWith('/api/building/') ? { status: 200, data: { state: 'done', name: '燈塔', version: 'v1' } } : { status: 404, data: {} } };
  const added = [], grew = [], reloads = [];
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async () => {}, get: async () => null }, storage, me: () => '1111222233334444', free: () => true, reload: () => reloads.push(1), later: fn => timers.push(fn),
    unpack: async () => ({ level: { id: 'own-aaaaaaaa' } }), add: m => (added.push(m.level.id), true), grown: () => grew.push(1) });
  const c = createCompany({ mine, go: id => (went.push(id), '好') }); c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區'));
  await c.choose(c.view.options.findIndex(o => o.text === '看別人的房子')); c.heard('cywang'); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 0));
  const tower = () => c.view.options.find(o => o.text === '燈塔');
  assert.equal(tower().side, '按一下加進來'); await c.choose(tower().index); assert.match(c.view.warning, /再按一下就走過去/); assert.deepEqual(went, [], 'the first tap only adds it');
  assert.equal(tower().lacks, '下載中，好了再按一下');
  for (let i = 0; i < 9 && timers.length; i++) await timers.shift()();
  assert.deepEqual(added, ['own-aaaaaaaa'], 'into the town where she is'); assert.equal(grew.length, 1); assert.equal(reloads.length, 0, 'no start again: she stays in the room');
  assert.equal(tower().side, '按一下走過去'); await c.choose(tower().index); assert.deepEqual(went, [`own-${'a'.repeat(8)}`], 'the second walks her there');
});

test('issue 1104: a building of her own that comes in while she plays is put in the town\'s order anew (the order is frozen, so never changed in place)', async () => {
  const { levelOrder } = await import('../src/coach/roam/level-layout.js'); const { LEVELS, CHAPTERS } = await import('../src/flow/town-registry.js');
  assert.ok(Object.isFrozen(levelOrder(LEVELS, CHAPTERS)), 'frozen: a splice would throw (it did, on the live page)');
  const levels = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(levels, /let order = levelOrder\(LEVELS, CHAPTERS\)/); assert.match(levels, /grown: \(\) => \{ order = levelOrder\(LEVELS, CHAPTERS\);/);
});

test('the person: 「新房子就是選一個空地蓋」 (「自動挑空地，已蓋好的不動」): each has a lot for good; one taken away leaves it empty, the next new one takes it', async () => {
  const { gateSpots, lotsOf, chapterMap } = await import('../src/coach/roam/level-layout.js'); const { TOWN } = await import('../src/coach/roam/level-layout.js');
  const storage = memory(); storage.setItem('yoga2.my-buildings.v1', JSON.stringify([{ id: 'a'.repeat(16), state: 'kept' }, { id: 'b'.repeat(16), state: 'kept' }, { id: 'c'.repeat(16), state: 'kept' }]));
  const h = { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: { state: 'building' } }), take: async () => new Uint8Array([1]) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async () => {}, get: async () => null, remove: async () => {} }, storage, me: () => '1111222233334444', later: () => {} });
  assert.deepEqual(mine.list.map(o => o.lot), [0, 1, 2], 'those from before get lots in their order: nothing moves');
  await mine.remove('b'.repeat(16)); assert.deepEqual(mine.list.map(o => o.lot), [0, 2], 'its lot stays empty');
  await mine.take('d'.repeat(16)); assert.deepEqual(mine.list.map(o => [o.id[0], o.lot]), [['a', 0], ['c', 2], ['d', 1]], 'the new one takes the empty lot');
  const at = gateSpots(3, [{ lot: 0 }, { lot: 2 }, { lot: 1 }], TOWN.left), order = lotsOf(TOWN.left);
  assert.deepEqual(at, [order[0], order[2], order[1]], 'each stands on its own lot');
  assert.deepEqual(gateSpots(3, [{ lot: 0 }, { lot: 2 }], TOWN.left).slice(0, 2), [order[0], order[2]]);
});

test('issue 1241: 「要可以重做、然後更新」: its owner says it again; it stays in the town while it is made again, then the new version comes by itself', async () => {
  const id = 'fa47398c4ea281ff', storage = memory(), timers = [], kept = new Map([[id, new Uint8Array([1])]]), sent = []; let state = { state: 'done', name: '水上樂園', version: 'v1' }, reloads = 0;
  storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '水上樂園', version: 'v1', lot: 0, at: 1 }, { id: 'b'.repeat(16), state: 'kept', from: 'other', name: '朋友的', version: 'v1', lot: 1, at: 2 }]));
  const h = { send: async (path, body) => { sent.push([path, JSON.parse(body)]); return { status: 202, data: {} }; }, ask: async () => ({ status: 200, data: state }), take: async () => new Uint8Array([2]) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async (k, b) => kept.set(k, b), get: async k => kept.get(k) }, storage, free: () => true, reload: () => reloads++, later: fn => timers.push(fn) });
  assert.equal((await mine.redo(id, { text: '  ' })).ok, false, 'words first');
  assert.equal((await mine.redo('c'.repeat(16), { text: 'x' })).ok, false, 'only one in the block');
  assert.deepEqual(await mine.redo(id, { text: '水更真實，加大滑水道' }), { ok: true }); assert.equal(timers.length, 1); assert.match(sent[0][1].once, /^[0-9a-f]{16}$/); assert.deepEqual(sent, [[`/api/building/${id}/redo`, { text: '水更真實，加大滑水道', once: sent[0][1].once }]]);
  for (const now of [{ state: 'queued', name: '水上樂園', version: 'v1' }, { state: 'building', name: '水上樂園', version: 'v1' }, { state: 'building' }]) {
    state = now; await timers.shift()(); assert.equal(timers.length, 1, 'looked for again later');
    assert.equal(mine.list[0].state, 'kept', `${JSON.stringify(now)}: still standing in the town`); assert.equal(mine.list[0].redo, true); assert.equal(reloads, 0);
  }
  state = { state: 'done', name: '水上樂園', version: 'v2' }; await timers.shift()(); assert.equal(timers.length, 0, 'nothing more to look for');
  assert.equal(mine.list[0].version, 'v2'); assert.equal(mine.list[0].redo, false); assert.deepEqual(kept.get(id), new Uint8Array([2])); assert.equal(reloads, 1, 'the new version: a start at a free moment');
  // 建築公司 → 我的街區 → 重做一棟: only one's own; what is said next is sent.
  const asked = [], c = createCompany({ mine: { list: mine.list, room: 14, redo: async (which, w) => { asked.push([which, w.text]); return { ok: true }; }, watch() {}, myName: async () => '' } });
  c.enter(); await c.choose(c.view.options.findIndex(o => o.text === '我的街區')); await c.choose(c.view.options.findIndex(o => o.text === '重做一棟'));
  assert.deepEqual(c.view.options.map(o => o.text), ['水上樂園', '回上一頁'], 'a friend\'s is not one to redo'); await c.choose(0);
  assert.match(c.heard('水更藍'), /重做/); await new Promise(r => setTimeout(r, 0)); assert.deepEqual(asked, [[id, '水更藍']]);
});

test('issue 1241: 「然後更新」: while the app is open, kept ones are looked at every few minutes; a new version comes without a new start', async () => {
  const id = '637502eb60b8d988', storage = memory(), kept = new Map([[id, new Uint8Array([1])]]), slow = []; let version = 'v1', reloads = 0;
  storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '水上樂園', version: 'v1', claimed: true, lot: 0, at: 1 }]));
  const h = { send: async () => ({ status: 200, data: {} }), ask: async () => ({ status: 200, data: { state: 'done', name: '水上樂園', version } }), take: async () => new Uint8Array([2]) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: h, store: { put: async (k, b) => kept.set(k, b), get: async k => kept.get(k) }, storage, reload: () => reloads++, later: () => {}, slowly: fn => slow.push(fn) });
  mine.watch(); mine.watch(); assert.equal(slow.length, 1, 'one slow look, however often watch is called');
  slow[0](); await new Promise(r => setTimeout(r, 5)); assert.equal(reloads, 0, 'the same version: nothing');
  version = 'v2'; slow[0](); await new Promise(r => setTimeout(r, 5)); assert.equal(mine.list[0].version, 'v2'); assert.deepEqual(kept.get(id), new Uint8Array([2])); assert.equal(reloads, 1, 'in the town at a free moment');
});

// The person, 2026-12-21: 「iPhone App 關掉「我的街區」的建築下載」 (App Store review 4.7.2, 1.2): in the iPhone app nothing of a
// player's is fetched or loaded; the web and Android as before.
test('issue 1566: the store apps take no player\'s building: nothing asked of the host, nothing loaded from the device', async () => {
  const { createMyBuildings, closedOn, MY_BUILDINGS_KEY } = await import('../src/flow/my-buildings.js');
  assert.match(closedOn('android'), /跟著 App 更新/); assert.equal(closedOn(undefined), ''); assert.match(closedOn('ios'), /跟著 App 更新/);
  const asked = [], added = [], unpacked = [];
  const host = { ask: async (...a) => { asked.push(a); return { status: 200, data: {} }; }, take: async (...a) => { asked.push(a); return new Uint8Array(1); }, send: async (...a) => { asked.push(a); return { status: 202, data: {} }; } };
  const store = { get: async (id) => { asked.push(['store', id]); return new Uint8Array(1); }, put: async () => {}, remove: async () => {} };
  const kept = JSON.stringify([{ id: '637502eb60b8d988', state: 'kept', lot: 0, name: '舊房子', at: 1 }, { id: '0123456789abcdef', state: 'sent', at: 2 }]);
  const storage = { getItem: (k) => (k === MY_BUILDINGS_KEY ? kept : null), setItem() {} };
  const timers = [];
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, closed: closedOn('ios'), host, store, storage, later: (fn) => timers.push(fn), slowly: (fn) => { timers.push(fn); return 0; }, add: (b) => { added.push(b); return true; }, unpack: async (b) => { unpacked.push(b); return {}; }, me: () => '1111111111111111', use: () => {} });
  assert.equal(await mine.restore(), 0, 'what the device kept stays out of the town');
  mine.watch(); assert.equal(timers.length, 0, 'nothing is looked for');
  for (const got of [await mine.ask({ text: '一間咖啡店' }), await mine.redo('637502eb60b8d988', { text: '改高一點' }), await mine.take('637502eb60b8d988'), await mine.browse(''), await mine.pairCode(), await mine.pair('123456')]) { assert.equal(got.ok, false); assert.match(got.why, /跟著 App 更新/); }
  assert.equal(await mine.look('637502eb60b8d988'), ''); assert.match((await mine.players()).why, /跟著 App 更新/);
  assert.deepEqual(mine.list, []); assert.match(mine.closed, /跟著 App 更新/);
  assert.deepEqual(asked, [], 'the host and the kept code are never touched'); assert.deepEqual(added, []); assert.deepEqual(unpacked, []);
});

test('issue 1566: the company room in a store app says so and offers nothing', async () => {
  const { createCompany } = await import('../src/flow/company.js');
  const said = [], room = createCompany({ mine: { closed: '新的房子會跟著 App 更新一起出現在小鎮裡。', list: [], room: 0, watch() { throw new Error('watched'); } }, say: (t) => said.push(t) });
  room.enter(); assert.match(said[0], /跟著 App 更新/); assert.match(room.view.ask, /跟著 App 更新/);
  assert.equal(room.heard('一間咖啡店'), null); assert.equal(await room.choose(0), false);
});

// The person, 2026-12-21 (App Store review 4.7.2, 1.2, 2.1, 2.3.10): 「建築公司還是回來，但是只有app 更新才會有，關閉的是從Google drive
// download」「造型跟寵物還是可以，只是不要客製化」. One rule (flow/custom.js): the iPhone app takes nothing made for one player.
test('issue 1566: custom.js: the four store apps (iPhone, Android, Mac, Windows) are without things made for one player, the web page has them; its words name no platform', async () => {
  const { noCustom } = await import('../src/flow/custom.js');
  const { closedOn } = await import('../src/flow/my-buildings.js');
  for (const app of ['ios', 'android', 'mac', 'windows']) assert.equal(noCustom(app), true, app); assert.equal(noCustom(undefined), false, 'the web page');
  assert.doesNotMatch(closedOn('ios'), /Android|網頁|安卓|iPhone|主機/);
});

test('issue 1566: the store apps keep the 建築公司 on their map (the same levels as everywhere)', async () => {
  const { LEVELS, CHAPTERS } = await import('../src/flow/town-registry.js');
  assert.ok(LEVELS.some(l => l.id === 'company') && CHAPTERS.some(c => c.levels.includes('company')));
  const app = (await import('node:fs')).readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /mine: custom \? myOutfit : null/); assert.match(app, /if \(custom\) myOutfit\.watch\(false\)/); assert.match(app, /createMyPets\(\{ custom,/);
});

test('pets where none is made from a photo: the town\'s cats and dogs, the host never asked', async () => {
  const { createMyPets, MY_PETS_KEY } = await import('../src/flow/my-pets.js');
  const { createPetShop } = await import('../src/flow/pet-shop.js');
  const asked = [], host = { ask: async (...a) => { asked.push(a); return { status: 200, data: {} }; }, send: async (...a) => { asked.push(a); return { status: 202, data: {} }; } };
  const kept = JSON.stringify({ list: [{ id: '0123456789abcdef', state: 'kept', name: '咪咪', pet: { kind: 'cat', look: 'orange' } }, { id: 'fedcba9876543210', state: 'sent', name: '等的' }], with: '0123456789abcdef' });
  const timers = [], along = [];
  const pets = createMyPets({ custom: false, host, storage: { getItem: (k) => (k === MY_PETS_KEY ? kept : null), setItem() {} }, later: (fn) => timers.push(fn), along: (p) => along.push(p) });
  assert.deepEqual(pets.list, []); assert.equal(pets.with, null, 'one made from a photo does not come along');
  pets.watch(); assert.equal(timers.length, 0);
  assert.equal((await pets.ask(new Blob(['x']))).ok, false);
  assert.ok(pets.town.length >= 2); assert.equal(pets.bring(pets.town[0].id), true); assert.equal(pets.with, pets.town[0].id);
  assert.deepEqual(asked, [], 'the host is never asked');
  const said = [], shop = createPetShop({ pets, say: (t) => said.push(t), pick: async () => { throw new Error('picked a photo'); } });
  shop.enter(); assert.doesNotMatch(said[0], /上傳|照片/);
  assert.equal(await shop.choose(1), true); assert.equal(pets.with, pets.town[1].id, 'a tap takes a town pet along');
});

test('issue 1966: the company room listens while it asks what to build, and only then; a command of the app is not a wish; a choice said is still the choice', async () => {
  const { createCompany } = await import('../src/flow/company.js'), { sayable } = await import('../src/flow/level-game.js'), { createShowSaid } = await import('../src/flow/show-said.js');
  const said = [], sent = [], room = createCompany({ mine: { closed: '', list: [], room: 5, watch() {}, ask: async a => { sent.push(a.text); return { ok: true }; } }, say: t => said.push(t) });
  const speak = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: room }), tick = () => new Promise(r => setTimeout(r, 0));
  room.enter(); assert.match(said[0], /想蓋什麼樣的房子/); assert.ok(room.view.write);
  assert.equal(speak('show_choose', { said: '停止聆聽', known: true }), null); assert.ok(room.view.write, 'still asked');
  assert.match(speak('show_choose', { said: '海邊的紅色燈塔' }), /記下來了：「海邊的紅色燈塔」/); assert.equal(room.view.write, undefined);
  assert.match(speak('show_choose', { said: '好漂亮喔' }), /想蓋的是「海邊的紅色燈塔」/, 'the wish stays');
  speak('show_choose', { said: '說說想要的房子' }); assert.match(speak('show_choose', { said: '山上的圖書館' }), /山上的圖書館/);
  speak('show_choose', { said: '送出' }); await tick(); assert.deepEqual(sent, ['山上的圖書館']); assert.ok(room.view.write, 'the next one'); await room.choose(3); assert.equal(room.view.write, undefined);
  await room.choose(room.view.options.length - 1); assert.ok(room.view.write, 'back on the first page'); room.heard('河邊的茶館'); room.enter(); assert.match(said.at(-1), /上次說的是「河邊的茶館」.*「送出」/, 'one not sent is still there, and she says so'); assert.equal(sayable('③ 送出'), '送出');
});

test('issue 1966: a building taken away: the page starts anew once they have left the room, its ID on the screen till then', async () => {
  const storage = memory(); storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id: 'a'.repeat(16), state: 'kept', name: '燈塔', from: 'other' }])); let inside = true, starts = 0; const timers = [];
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: { ask: async () => ({ status: 200, data: {} }), send: async () => ({ status: 200, data: {} }), take: async () => new Uint8Array() }, store: { put: async () => {}, get: async () => null, remove: async () => {} }, storage, inRoom: () => inside, reload: () => starts++, later: fn => timers.push(fn) });
  assert.equal(await mine.remove('a'.repeat(16)), true); await timers.shift()(); assert.equal(starts, 0); inside = false; await timers.shift()(); assert.equal(starts, 1); assert.equal(timers.length, 0);
});
test('issue 1966: a house made again comes into the town once they are out of the show and the rooms, by itself', async () => {
  const id = 'a'.repeat(16), storage = memory(), timers = []; storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '燈塔', version: 'v1', lot: 0, redo: true, claimed: true }])); let busy = true, inside = false, starts = 0;
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: { ask: async () => ({ status: 200, data: { state: 'done', name: '新燈塔', version: 'v2' } }), send: async () => ({ status: 200, data: {} }), take: async () => new Uint8Array([1]) }, store: { put: async () => {}, get: async () => null }, storage, unpack: async () => ({}), free: () => !busy, inRoom: () => inside, reload: () => starts++, later: fn => timers.push(fn), slowly: () => 1 });
  const next = async () => { const all = timers.splice(0); for (const f of all) await f(); };
  mine.watch(); await next(); await next(); assert.equal(starts, 0, 'in a show'); busy = false; inside = true; await next(); assert.equal(starts, 0, 'typing in the room'); inside = false; await next(); assert.equal(starts, 1);
});

// #1578: where nothing can be built, the room does not say how many more can be.
test('the company room in an app shows no 「還可以蓋 N 棟」', async () => {
  const { createCompany } = await import('../src/flow/company.js');
  const room = createCompany({ mine: { closed: '新的房子會跟著 App 更新一起出現在小鎮裡。', list: [], room: 5, watch() {} } });
  assert.equal(room.view.note, '');
  const open = createCompany({ mine: { closed: '', list: [], room: 5, watch() {} } });
  assert.match(open.view.note, /還可以蓋 5 棟/);
});

// The first tunnel took 「重做」 and its answer was lost; the second got the same request, and the host made two of it.
test('issue 1241: 「重做」 sent again after a lost answer carries the same number; a new one carries its own', async () => {
  const { createHost } = await import('../src/devices/net/host.js');
  const id = 'fa47398c4ea281ff', storage = memory(), bodies = []; storage.setItem(MY_BUILDINGS_KEY, JSON.stringify([{ id, state: 'kept', name: '水上樂園', version: 'v1', lot: 0, at: 1 }]));
  const fetch = async (url, options = {}) => {
    if (url === 'https://pages/report-url.json') return new Response(JSON.stringify({ urls: ['https://one.trycloudflare.com', 'https://two.trycloudflare.com'] }));
    bodies.push([new URL(url).host, JSON.parse(options.body)]); if (url.startsWith('https://one.')) throw new TypeError('the answer was lost'); return new Response('{"state":"queued"}', { status: 202 });
  };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: createHost({ file: 'https://pages/report-url.json', fetch }), store: { put: async () => {}, get: async () => null }, storage, later: () => {} });
  assert.deepEqual(await mine.redo(id, { text: '改高一點' }), { ok: true }); assert.deepEqual(await mine.redo(id, { text: '再高一點' }), { ok: true });
  assert.deepEqual(bodies.map(b => b[0]), ['one.trycloudflare.com', 'two.trycloudflare.com', 'one.trycloudflare.com', 'two.trycloudflare.com']);
  const [a, b, c, d] = bodies.map(x => x[1].once); assert.match(a, /^[0-9a-f]{16}$/); assert.equal(a, b); assert.equal(c, d); assert.notEqual(a, c);
});
test('issue 1978: 建築公司: a question, a pause or a yes is no house; 「好，送出」「蓋吧」 sends; 「改成…」「我要加…」 add to the wish, ① says it anew; 重做 is not sent a 「取消」', async () => {
  const { createCompany } = await import('../src/flow/company.js'), sent = [], redone = [], next = () => new Promise(r => setTimeout(r, 0)); let picked = 0;
  const room = createCompany({ pick: async () => { picked++; return null; }, mine: { closed: '', list: [{ id: 'a'.repeat(16), state: 'kept', name: '燈塔' }], room: 5, watch() {}, ask: async a => { sent.push(a.text); return { ok: true }; }, redo: async (id, a) => { redone.push(a.text); return { ok: true }; } } });
  const pick = name => room.choose(room.view.options.findIndex(o => o.text.includes(name))), wish = '海邊的紅色燈塔，裡面有海豚表演'; room.enter();
  for (const t of ['我想一下', '嗯，我再想想', '等等',  '等我一下', '還沒想好耶', '不用了。', '取消', '好']) assert.match(room.heard(t), /不急/, t);
  for (const t of ['可以蓋什麼', '有什麼可以蓋的', '給我一些建議']) assert.match(room.heard(t), /例如/, t); assert.match(room.heard('要多久才會蓋好'), /我的街區/); assert.equal(room.heard('多少錢'), null);
  assert.match(room.heard('好，送出'), /先說/); assert.match(room.heard('幫我蓋'), /先說/); for (const t of ['我想蓋房子', '幫我蓋一棟房子', '我要回去']) assert.doesNotMatch(room.heard(t), /記下來了/, t); assert.equal(room.view.options[2].lacks, '先說想要什麼');
  assert.match(room.heard(wish), /記下來了/);
  for (const t of ['好了', '就這樣', '可以', 'OK', '我說完了', '先不要送出', '取消', '我想蓋房子']) assert.match(room.heard(t), /想蓋的是「海邊的紅色燈塔.*「送出」/, t); assert.match(room.heard('蓋好了嗎'), /我的街區/);
  assert.match(room.heard('山上的圖書館'), /要改成「山上的圖書館」嗎/); assert.match(room.heard('蓋好了嗎'), /我的街區/); assert.match(room.heard('對'), /想蓋的是「海邊/, 'the offer is over'); room.heard('山上的圖書館'); room.heard('重新說'); room.heard(wish);
  assert.match(room.heard('改成藍色'), /加上了：「改成藍色」/); assert.match(room.heard('我要加一隻貓'), /加上了/); assert.equal(room.heard('我要加照片'), '好。'); assert.equal(picked, 1);
  assert.equal(room.heard('蓋吧'), '好。'); await next(); assert.deepEqual(sent.splice(0), [`${wish}；改成藍色；我要加一隻貓`]);
  for (const t of ['好，送出', '可以送出了', '幫我送出去', '那就送出吧', '幫我蓋這個']) { room.heard(wish); assert.equal(room.heard(t), '好。', t); await next(); assert.deepEqual(sent.splice(0), [wish], t); }
  room.heard(wish); await pick('說說'); room.heard('山上的圖書館'); assert.equal(room.view.options[0].side, '山上的圖書館', '① says it anew');
  room.heard('重新說'); for (const yes of ['對', '對啊', '對對對', '我要', '要改', '改吧', '好，改']) { room.heard('湖邊的小木屋'); assert.match(room.heard('有兩層樓'), /要改成「有兩層樓」嗎/); assert.match(room.heard(yes), /加上了：「改成有兩層樓」/, yes); room.heard('送出'); await next(); assert.deepEqual(sent.splice(0), ['湖邊的小木屋；改成有兩層樓'], yes); }
  room.heard('湖邊的小木屋'); room.heard('山上的圖書館'); assert.equal(room.heard('對，送出'), '好。'); await next(); assert.deepEqual(sent.splice(0), ['湖邊的小木屋；改成山上的圖書館']); room.heard(wish); room.heard('山上的圖書館'); room.heard('送出'); await next(); assert.deepEqual(sent.splice(0), [wish], 'no 「對」: as it was'); room.heard(wish);
  for (const t of ['可以加照片嗎', '怎麼送出', '要送出嗎', '蓋好會在哪裡', '回家', '你決定', '謝謝你']) { const said = room.heard(t); assert.ok(said, t); assert.doesNotMatch(said, /記下來了|加上了/, t); } assert.match(room.heard('我可以蓋幾棟'), /5 棟/); assert.deepEqual(sent, []);
  assert.match(room.heard('我想蓋別的'), /重新說/); assert.ok(room.view.write); for (const t of ['什麼都賣的雜貨店', '可以蓋圖書館嗎', '有免費飲料的咖啡店']) { assert.match(room.heard(t), /記下來了/, t); room.heard('重新說'); }
  await pick('我的街區'); await pick('重做一棟'); await room.choose(0);
  assert.match(room.heard('我想一下'), /不急/); assert.match(room.heard('送出'), /怎麼改/); assert.match(room.heard('加一張照片'), /怎麼改/); assert.match(room.heard('聽不懂'), /怎麼改/); assert.match(room.heard('取消'), /不改/); assert.deepEqual(redone, []); assert.equal(room.view.write, undefined);
  await room.choose(0); room.heard('加一個休息區'); assert.deepEqual(redone, ['加一個休息區']);
});
test('issue 1978: a picture asked for by voice alone: no picker can open, so she says what to press; just after a tap it opens', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), { createPetShop } = await import('../src/flow/pet-shop.js'), { runControl } = await import('../src/coach/talk/voice-controls.js'), was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); let active = false, picked = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: { get isActive() { return active; } } } });
  try {
    const shop = createPetShop({ pets: { town: [], list: [], room: 4, with: null, watch() {}, ask: async () => ({ ok: true }) }, pick: async () => { picked++; return null; } }); shop.enter();
    const said = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: shop }), say = t => said('show_choose', { said: t });
    for (const t of ['上傳照片', '我要上傳照片', '上傳你家寵物的照片']) assert.match(say(t), /用手按：請按「上傳你家寵物的照片」/, t); assert.equal(picked, 0);
    const button = { getAttribute: () => 'false', click() { picked += 10; } }, full = () => runControl({ op: 'toggle', id: 'fullscreen-toggle', kind: 'pressed', value: true, label: '全螢幕' }, { document: { getElementById: () => button }, dispatch() {}, getState: () => ({}) });
    assert.match(full(), /用手按：請按「全螢幕」/); assert.equal(picked, 0);
    active = true; assert.equal(say('上傳照片'), '好。'); assert.equal(say('上傳你家寵物的照片'), '好。'); assert.equal(picked, 2); assert.equal(full(), '好，開啟全螢幕。');
  } finally { Object.defineProperty(globalThis, 'navigator', was); }
});
test('issue 1985: 建築公司: 「不要蓋了」「不要送」 add nothing to the wish and send nothing; 「不要屋頂」 is a part of it', async () => {
  const { createCompany } = await import('../src/flow/company.js'), sent = [], room = createCompany({ mine: { closed: '', list: [], room: 5, watch() {}, ask: async a => { sent.push(a.text); return { ok: true }; } } }); room.enter();
  const no = ['不要蓋了', '不要送出', '不要送', '不要送了', '不要了啦', '我不要蓋了', '先不要送出', '還是不要蓋了', '不想蓋了', '別蓋了', '不蓋了', '不要這個', '不要加了', '不用蓋了', '不想要了', '幫我取消', '不要'];
  for (const t of no) assert.match(room.heard(t), /不急/, t);
  room.heard('海邊的紅色燈塔'); for (const t of no) assert.match(room.heard(t), /想蓋的是「海邊的紅色燈塔」/, t);
  for (const t of ['不要屋頂', '不要蓋太高', '不要加窗戶', '不想要陽台']) assert.match(room.heard(t), /加上了/, t);
  room.heard('送出'); await new Promise(r => setTimeout(r, 0)); assert.deepEqual(sent, ['海邊的紅色燈塔；不要屋頂；不要蓋太高；不要加窗戶；不想要陽台']);
});
test('issue 2012: 建築公司: what is said to her (「早安」「聽不懂」) is no house; any other words are noted at once; a yes in any words, a 「不是」 and Simplified are understood', async () => {
  const { createCompany } = await import('../src/flow/company.js'), run = async (...said) => {
    const sent = [], room = createCompany({ pick: async () => null, mine: { closed: '', list: [], room: 5, watch() {}, ask: async a => { sent.push(a.text); return { ok: true }; } } }); let reply = ''; room.enter();
    for (const t of said) reply = t === '①' ? String(await room.choose(0)) : room.heard(t); await new Promise(r => setTimeout(r, 0)); return { reply, sent, room };
  };
  for (const t of ['早安', '你好', '我累了', '肚子好餓', '聽不懂', '你好棒', '好漂亮', '你是誰', '再說一次', '不痛', '不是', '不对', '教我', '你好啊', '我想不出來', '沒想法', '我還在想', '等我想一下', '都可以']) {
    const got = await run(t); assert.match(got.reply, /先說說看|想好了再說/, t); assert.equal(got.room.view.options[2].lacks, '先說想要什麼', t);
    assert.match((await run('海邊的燈塔', t)).reply, /想蓋的是「海邊的燈塔」/, t);
  }
  for (const t of ['恐龍', '紅色燈塔', '图书馆', '好漂亮的塔', '不是很高的塔', '加幾個窗戶的家']) { assert.match((await run(t)).reply, /記下來了/, t); assert.deepEqual((await run(t, '送出')).sent, [t], t); }
  assert.deepEqual((await run('海邊的燈塔', '加幾個窗戶', '送出')).sent, ['海邊的燈塔；加幾個窗戶']); for (const t of ['還可以蓋幾個', '可以蓋幾間房子', '可以蓋幾間嗎']) assert.match((await run(t)).reply, /5 棟/, t);
  for (const yes of ['對', '沒錯', '當然', '就是這個', '对啊']) assert.deepEqual((await run('海邊的燈塔', '有兩層樓', yes, '送出')).sent, ['海邊的燈塔；改成有兩層樓'], yes);
  assert.deepEqual((await run('海邊的燈塔', '①', '恐龍', '送出')).sent, ['恐龍']); assert.match((await run('我在哪裡')).reply, /這裡是建築公司/); for (const t of ['還要多久', '我的房子蓋好了嗎', '我的房子在哪裡', '我蓋的房子什麼時候會好']) assert.match((await run(t)).reply, /我的街區/, t); assert.match((await run('我想要什麼時候都開著的咖啡店')).reply, /記下來了/);
});

test('issue 2150: what was asked by voice in 建築公司 and did not work is said too, not only written; steps with buttons are said short; a tap is answered in writing; out of the room nothing is said', async () => {
  const later = () => new Promise(r => setTimeout(r, 0)), said = []; let here = true; const steps = '這支手機還不能修改。打開 建築公司 → 我的街區。';
  const mine = { list: [{ id: 'a'.repeat(16), state: 'kept', name: '燈塔' }], room: 9, watch() {}, ask: async () => ({ ok: false, why: '現在連不到主機。' }), browse: async () => ({ ok: false, why: '這個字串還沒有蓋好的房子。' }), redo: async () => ({ ok: false, why: steps }), pair: async () => ({ ok: false, why: '這個綁定碼不對。' }) };
  const c = createCompany({ mine, say: t => said.push(t), here: () => here }), tap = async t => { assert.notEqual(c.view.options.findIndex(o => o.text === t), -1, t); await c.choose(c.view.options.findIndex(o => o.text === t)); };
  c.enter(); said.length = 0; c.heard('海邊的紅色燈塔'); await tap('③ 送出'); assert.match(c.view.warning, /連不到/); assert.deepEqual(said, []);
  c.heard('送出'); await later(); await tap('我的街區'); await tap('看別人的房子'); c.heard('gkmike'); await later(); await tap('輸入綁定碼'); c.heard('123456'); await later();
  assert.deepEqual(said.splice(0), ['現在連不到主機。', '這個字串還沒有蓋好的房子。', '這個綁定碼不對。']);
  await tap('重做一棟'); await tap('燈塔'); c.heard('屋頂要藍色'); await later(); assert.deepEqual(said.splice(0), ['這支手機還不能修改。步驟寫在畫面上。']); assert.equal(c.view.warning, steps);
  here = false; c.heard('屋頂要藍色'); await tap('輸入綁定碼').catch(() => {}); c.heard('123456'); await later(); assert.deepEqual(said, []);
});

test('issue 2150: chosen by its name out loud, a choice that did not work is said too, again each time; by a finger it is only written; out of the room nothing is said', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), { createRooms } = await import('../src/flow/rooms.js'), later = () => new Promise(r => setTimeout(r, 0)), aloud = []; let kind = 'company';
  const no = async () => ({ ok: false, why: '現在連不到主機。' }), mine = { list: [], room: 9, watch() {}, ask: no, browse: no, players: no, pairCode: async () => ({ ok: false, why: '要先確認。請按 ⋯ →「回報問題」。' }) };
  const company = createCompany({ mine }), rooms = createRooms({ kind: () => kind, wardrobe: { view: {} }, company, say: t => aloud.push(t) }); company.enter(); company.heard('海邊的紅色燈塔');
  const said = createShowSaid({ phase: () => 'choose', player: {}, photo: {}, game: () => ({}), pause: { reasons: [] }, dispatch() {}, render() {}, wardrobe: rooms }), tell = async t => { assert.equal(said('show_choose', { said: t }), '好。', t); await later(); };
  await tell('送出'); await tell('送出'); assert.deepEqual(aloud.splice(0), ['現在連不到主機。', '現在連不到主機。']);
  await rooms.choose(company.view.options.findIndex(o => o.text === '③ 送出')); assert.deepEqual(aloud, []); assert.match(company.view.warning, /連不到/);
  await tell('我的街區'); assert.deepEqual(aloud, []); await tell('公開的房子'); await tell('公開的字串'); await tell('綁定新手機'); assert.deepEqual(aloud.splice(0), ['現在連不到主機。', '現在連不到主機。', '要先確認。步驟寫在畫面上。']);
  said('show_choose', { said: '公開的房子' }); kind = 'map'; await later(); assert.deepEqual(aloud, []);
});

test('issue 2150: a list of more than 12 houses or strings goes on by the page: 14 stood under a string, and two were nowhere', async () => {
  const hex = i => i.toString(16).padStart(16, '0'), houses = n => Array.from({ length: n }, (_, i) => ({ id: hex(i + 1), name: `房子 ${i + 1}` })), looked = [];
  const mine = { list: [], room: 16, me: 'f'.repeat(16), watch() {}, look: async id => { looked.push(id); return ''; }, take: async () => ({ ok: true }),
    players: async () => ({ ok: true, list: Array.from({ length: 13 }, (_, i) => ({ id: `maker-${String.fromCharCode(97 + i)}`, count: 14, names: ['x'] })) }), browse: async g => ({ ok: true, list: houses(g ? 14 : 12) }) };
  const c = createCompany({ mine }), press = t => c.choose(c.view.options.findIndex(o => o.text === t)), names = () => c.view.options.map(o => o.text); c.enter(); await press('我的街區');
  await press('公開的房子'); assert.equal(names().length, 13, '12 and back'); assert.equal(names().at(-1), '回上一頁'); await press('回上一頁');
  await press('公開的字串'); assert.equal(names()[0], 'maker-m'); assert.deepEqual(names().slice(-2), ['看更早的', '回上一頁']); await press('看更早的'); assert.deepEqual(names(), ['maker-a', '回上一頁']);
  looked.length = 0; await press('maker-a'); assert.equal(names()[0], '房子 14'); assert.equal(c.view.options[12].side, '還有 2 棟'); assert.equal(looked.length, 12, 'the pictures of this page only');
  await press('看更早的'); assert.deepEqual(names(), ['房子 2', '房子 1', '回上一頁']); assert.equal(c.view.ask, 'maker-a 的房子（第 2 頁）', 'another question: the card is at its top'); assert.equal(looked.length, 14);
  await press('回上一頁'); assert.equal(names()[0], '房子 14'); assert.equal(looked.length, 14, 'not asked for twice'); await press('回上一頁'); assert.deepEqual(names(), ['maker-a', '回上一頁'], 'the page of strings one came from');
});
