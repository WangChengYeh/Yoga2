// The player's own things and our host, both ends in step (2026-12-23, the whole logic gone through): what is kept stays, a lost
// answer or a host started again leaves nothing waiting for ever, and the cards say what is so now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMyBuildings, MY_BUILDINGS_KEY } from '../src/flow/my-buildings.js';
import { createCompany } from '../src/flow/company.js';
import { createMyPets } from '../src/flow/my-pets.js';
import { createMyOutfit, MADE_KEY, MY_OUTFIT_KEY } from '../src/flow/my-outfit.js';
import { createWardrobe } from '../src/flow/wardrobe.js';
import { createClothes, CLOTHES_KEY } from '../src/coach/model/clothes.js';
import { setupCoachPanel, setCoachWearer, createCoachSwitch } from '../src/coach/model/coach-glb.js';
import { untilAnswer, createHost, NO_ANSWER } from '../src/devices/net/host.js';

const memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: k => { delete data[k]; } });
const A = 'a'.repeat(16), B = 'b'.repeat(16), later = () => new Promise(r => setTimeout(r, 0));
const block = (list, host, more = {}) => {
  const storage = memory({ [MY_BUILDINGS_KEY]: JSON.stringify(list) }), timers = [], took = [];
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: { send: async () => ({ status: 200, data: {} }), take: async p => (took.push(p), new Uint8Array([1])), ...host }, store: { put: async () => {}, get: async () => new Uint8Array([1]) }, storage, me: () => '1'.repeat(16),
    free: () => false, reload: () => {}, later: fn => timers.push(fn), slowly: () => 0, unpack: async () => ({ level: { id: 'own-aaaaaaaa' } }), add: () => true, ...more });
  return { mine, storage, timers, took, once: async () => { mine.watch(); await timers.shift()(); } };
};

test('issue 1857: a kept building stays in the town when the host has no record of it; one never taken is told so', async () => {
  const h = block([{ id: A, state: 'kept', name: '燈塔', version: 'v1', lot: 0, claimed: true, redo: true }, { id: B, state: 'sent', lot: 1 }], { ask: async () => ({ status: 404, data: {} }) });
  await h.once(); assert.deepEqual(h.mine.list.map(o => [o.state, o.lot]), [['kept', 0], ['failed', undefined]]);
  assert.equal(h.mine.list[0].redo, false, 'not asked for every half minute for ever'); assert.equal(await h.mine.restore(), 1, 'and at the next start');
});

test('issue 1857: a part of the host that is off (503) is a host that is not there: nothing changes, it is looked for again', async () => {
  const host = createHost({ fixed: 'https://h.example', player: () => '', fetch: async () => ({ ok: false, status: 503, headers: new Headers(), json: async () => ({ error: 'buildings are off here now' }) }) });
  const h = block([{ id: A, state: 'sent', lot: 0 }], { ask: p => host.ask(p) }); await h.once(); assert.equal(h.mine.list[0].state, 'sent'); assert.equal(h.timers.length, 1);
});

test('issue 1858: the first answer lost, the second tunnel says 409 for the ID made here: taken, and kept on the list', async () => {
  const send = async () => ({ status: 409, data: { error: '這個 ID 已經送過了。' } }), storage = memory();
  const h = block([], { send }); assert.deepEqual(await h.mine.ask({ text: '燈塔' }), { ok: true }); assert.equal(h.mine.list.length, 1);
  const pets = createMyPets({ host: { send }, storage, later: () => {} }); assert.deepEqual(await pets.ask(new Blob(['x'])), { ok: true }); assert.equal(pets.list[0].state, 'sent');
  const outfit = createMyOutfit({ host: { send }, storage, pick: async () => new Blob(['x']), later: () => {}, player: () => '' }); assert.equal(await outfit.upload(), true); assert.equal(outfit.view.state, 'sent');
});

test('issue 1860: being made again: whoever takes it now gets the made one; refused, the old one stays and says why', async () => {
  let data = { state: 'building', name: '燈塔', version: 'v1' };
  const h = block([{ id: A, state: 'sent', lot: 0 }, { id: B, state: 'kept', name: '茶屋', version: 'v1', lot: 1, claimed: true, redo: true }], { ask: async p => ({ status: 200, data: p.includes(B) ? { ...data, name: '茶屋' } : data }) });
  await h.once(); assert.deepEqual(h.took, [`/api/building/${A}/building.zip`]); assert.equal(h.mine.list[0].state, 'kept'); assert.equal(h.mine.list[1].redo, true, 'still being made again');
  data = { state: 'done', name: '燈塔', version: 'v1', why: '不放別人的角色' }; await h.timers.shift()(); assert.equal(h.timers.length, 0, 'nothing more to look for');
  assert.deepEqual([h.mine.list[1].state, h.mine.list[1].redo, h.mine.list[1].why], ['kept', false, '不放別人的角色']);
  const c = createCompany({ mine: h.mine }), pick = t => c.choose(c.view.options.findIndex(o => o.text === t)); c.enter(); await pick('我的街區'); await pick('重做一棟');
  assert.equal(c.view.options.find(o => o.text === '茶屋').side, '上次沒重做成'); await pick('茶屋'); assert.match(c.view.warning, /不放別人的角色/);
});

test('issue 1860: building-pack --refuse: one already made is as it was before, with why; a new one is failed', () => {
  const drive = mkdtempSync(join(tmpdir(), 'yoga2-refuse-')), folder = join(drive, 'buildings', A), state = () => JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8'));
  try {
    mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, 'request.json'), '{"text":"x"}'); const refuse = () => execFileSync(process.execPath, ['scripts/building-pack.mjs', A, '--refuse', '不行', '--drive', drive]);
    writeFileSync(join(folder, 'state.json'), '{"state":"queued"}'); refuse(); assert.deepEqual(state(), { state: 'failed', why: '不行' });
    writeFileSync(join(folder, 'state.json'), '{"state":"building","name":"燈塔","version":"v1"}'); refuse(); assert.deepEqual(state(), { state: 'done', name: '燈塔', version: 'v1', why: '不行' });
  } finally { rmSync(drive, { recursive: true, force: true }); }
});

test('issue 1861: what is sent has time of its own: a report of 4.8 MB on a slow phone is not cut off after a minute', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hangs = (url, { signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => fail(new Error('aborted')))); let over = false;
  const sending = untilAnswer(hangs, 'https://h.example/api/report', { method: 'POST', body: new Blob([new Uint8Array(4_800_000)]) }); sending.catch(() => {}).finally(() => { over = true; });
  t.mock.timers.tick(150000); await new Promise(r => setImmediate(r)); assert.equal(over, false, 'still going out at 32 KB a second'); t.mock.timers.tick(6000); await assert.rejects(sending, { message: NO_ANSWER });
});

test('issue 1859: a new 我的造型 puts away what was chosen before, on her too: it can be chosen again, and does not come back by itself', async () => {
  const storage = memory(), seen = [], c = createClothes({ storage, net: { get: async () => new Uint8Array(1) }, decode: async () => ({ dispose() {} }), dress: () => ({ wear: (kind, g) => seen.push([kind, g?.id || 'own']) }) });
  await c.arrive({}); const [top] = c.all('top'), [low] = c.all('bottom'); await c.wear('top', top.id); c.forget(); await c.arrive({});
  assert.equal(c.worn('top'), null); await c.wear('bottom', low.id); assert.deepEqual(JSON.parse(storage.data[CLOTHES_KEY]), { by: { Luna: { top: null, bottom: low.id } } });
  seen.length = 0; assert.equal(await c.wear('top', top.id), true); assert.deepEqual(seen, [['top', top.id]]);
});

test('issue 1859: a finished 造型 this device cannot keep: said, on the list, and the room goes on', async () => {
  const storage = memory({ [MY_OUTFIT_KEY]: JSON.stringify({ id: A, coach: 'luna', state: 'sent' }) }); let full = true;
  const m = createMyOutfit({ storage, player: () => '', later: () => {}, host: { ask: async () => ({ status: 200, data: { state: 'done' } }), send: async () => ({ status: 200, data: {} }), take: async () => new Uint8Array(4) },
    change: { use: async () => { if (full) throw new Error('QuotaExceededError'); return true; } } });
  assert.equal(await m.look(), true); assert.equal(m.view.state, 'failed'); assert.match(m.view.line, /存不下/); assert.deepEqual(m.made.map(o => [o.id, o.worn]), [[A, false]]);
  full = false; assert.equal(await m.again(A), true); assert.equal(m.view.state, 'worn');
});

test('issue 1859: 我的造型: one taken off and then taken again stays on the list; the host away once is asked again next time in the room', async () => {
  const storage = memory(), list = () => JSON.parse(storage.data[MADE_KEY] || '[]').map(o => o.id); let up = false, asked = 0;
  const make = () => createMyOutfit({ storage, player: () => 'e'.repeat(16), later: () => {}, change: { use: async () => true }, host: { send: async () => ({ status: 200, data: {} }), take: async () => new Uint8Array(4), ask: async () => { asked++; if (!up) throw new Error('offline'); return { status: 200, data: [{ id: 'd'.repeat(16), coach: 'luna' }] }; } } });
  let m = make(); await m.again(A, 'luna'); await m.remove(A); assert.deepEqual(make().made, [], 'worn and taken off: not back by itself');
  await m.again(A, 'luna'); await m.again(B, 'luna'); m = make(); assert.deepEqual(m.made.map(o => o.id), [B, A]);
  m.watch(); await later(); up = true; m.watch(); await later(); assert.equal(asked, 2); assert.ok(list().includes('d'.repeat(16)));
  m.watch(); await later(); assert.equal(asked, 2, 'once it has answered, not again');
});

test('issue 1966: an old 造型 put on while a new one is being made: the new one still comes, and one that fails takes nothing off', async () => {
  const storage = memory({ [MY_OUTFIT_KEY]: JSON.stringify({ id: B, coach: 'luna', state: 'sent' }), [MADE_KEY]: JSON.stringify([{ id: A, coach: 'luna' }]) }), worn = []; let answer = { state: 'working' };
  const make = () => createMyOutfit({ storage, player: () => '', later: () => {}, host: { ask: async path => ({ status: 200, data: path.endsWith(B) ? answer : {} }), send: async () => ({ status: 200, data: {} }), take: async path => { worn.push(path.split('/')[3]); return new Uint8Array(4); } }, change: { use: async () => true } });
  let m = make(); assert.equal(await m.again(A), true); assert.equal(m.view.state, 'sent'); assert.equal(m.base, 'luna'); assert.equal(await m.upload(), false, 'one at a time');
  m = make(); assert.equal(await m.look(), false); answer = { state: 'done' }; assert.equal(await m.look(), true); assert.deepEqual(worn, [A, B]); assert.equal(m.view.state, 'worn'); assert.deepEqual(m.made.map(o => [o.id, o.worn]), [[B, true], [A, false]]);
  storage.setItem(MY_OUTFIT_KEY, JSON.stringify({ base: 'luna', id: A, state: 'worn', next: { id: B, coach: 'luna' } })); answer = { state: 'failed', why: '看不清楚衣服' }; m = make(); assert.equal(await m.look(), true); assert.equal(m.view.state, 'worn'); assert.equal(m.view.line, '看不清楚衣服'); assert.equal(await m.look(), false);
});

test('issue 1859: the Cosplay 館 entered anew listens for no string: the next thing said is not taken for one', async () => {
  const w = createWardrobe({ mine: { view: { state: 'none', line: '', coach: 'Luna' }, made: [], watch() {}, browse: async () => ({ ok: false, why: '' }) } }), pick = t => w.choose(w.view.options.findIndex(o => o.text === t));
  w.enter(); await pick('我的造型'); await pick('看別人的造型'); assert.ok(w.view.write); w.enter(); assert.equal(w.view.write, undefined); assert.equal(w.heard('今天天氣好'), null);
});

test('issue 1859: 「換教練」: 還原 Luna and the name on the card are what is so now, whoever changed her (issue 1107: the page stays)', async () => {
  const els = {}; for (const id of ['coach-glb', 'coach-reset', 'coach-glb-status']) els[id] = { value: '', hidden: false, textContent: '', on: {}, addEventListener(t, f) { this.on[t] = f; } };
  let name = null; const store = { save: async (g, n) => { name = n; }, remove: async () => { name = null; } }, load = async () => ({}), reload = () => assert.fail('the page stays');
  setCoachWearer(async () => {});
  try {
    setupCoachPanel({ document: { getElementById: id => els[id] }, store, load, reload, current: () => name }); const [reset, card] = [els['coach-reset'], els['coach-glb-status']]; assert.equal(reset.hidden, true);
    els['coach-glb'].files = [new File(['x'], 'mine.glb')]; await els['coach-glb'].on.change(); assert.equal(reset.hidden, false); assert.match(card.textContent, /目前教練：mine\.glb（你的 GLB）/);
    await reset.on.click(); assert.equal(reset.hidden, true); assert.match(card.textContent, /Luna（預設）/);
    await createCoachSwitch({ store, load }).use(new Uint8Array([1]), '阿橘', { checked: true }); assert.equal(reset.hidden, false); assert.match(card.textContent, /目前教練：阿橘。/);
  } finally { setCoachWearer(null); }
  assert.match(readFileSync('src/app.js', 'utf8'), /setupCoachPanel\(\{ document, current: \(\) => coachName \}\)/);
});

test('issue 1857: a finished house this device cannot keep is told so once, not fetched every half minute; a tap on it fetches it again', async () => {
  let full = true; const kept = [], fails = [], store = { get: async () => null, put: async k => { if (full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); kept.push(k); } };
  const h = block([{ id: A, state: 'sent', lot: 0 }], { ask: async () => ({ status: 200, data: { state: 'done', name: '燈塔', version: 'v1' } }) }, { store, onFailure: (a, b, c) => fails.push(c.stage) });
  await h.once(); assert.equal(h.timers.length, 0, 'nothing more to look for'); assert.equal(h.took.length, 1); assert.deepEqual(fails, ['keep']);
  assert.equal(h.mine.list[0].state, 'failed'); assert.match(h.mine.list[0].why, /存不下/);
  const c = createCompany({ mine: h.mine }), pick = t => c.choose(c.view.options.findIndex(o => o.text === t)), house = () => c.view.options.find(o => o.text === '燈塔');
  c.enter(); await pick('我的街區'); assert.match(house().side, /再拿一次/); assert.equal(house().lacks, undefined, 'it can be pressed');
  full = false; await pick('燈塔'); await h.timers.shift()(); assert.deepEqual(kept, [A]); assert.equal(h.mine.list[0].state, 'kept'); assert.equal(h.mine.list[0].why, undefined);
});

// Found by a tracer: added again by its ID, it waited at 「排隊中」 until the page was opened anew.
test('issue 1857: a house that did not fit, added again by its ID (as it is, or after it was taken away): fetched again', async () => {
  for (const away of [false, true]) {
    let full = true; const h = block([], { ask: async () => ({ status: 200, data: { state: 'done', name: '燈塔', version: 'v1' } }) }, { store: { get: async () => null, remove: async () => {}, put: async () => { if (full) throw new Error('full'); } } });
    assert.deepEqual(await h.mine.take(A), { ok: true }); await h.timers.shift()(); assert.equal(h.mine.list[0].state, 'failed'); assert.equal(h.timers.length, 0);
    full = false; if (away) await h.mine.remove(A); assert.deepEqual(await h.mine.take(A), { ok: true }); await h.timers.shift()(); assert.deepEqual([h.mine.list[0].state, h.took.length], ['kept', 2]);
  }
});

test('issue 1857: a new version that does not fit: the old house stays, says why, and the new one is not fetched again and again', async () => {
  const slow = [], h = block([{ id: A, state: 'kept', name: '燈塔', version: 'v1', lot: 0, claimed: true, redo: true }], { ask: async () => ({ status: 200, data: { state: 'done', name: '燈塔', version: 'v2' } }) }, { slowly: f => slow.push(f),
    store: { get: async () => null, put: async () => { throw new Error('full'); } } });
  await h.once(); slow[0](); await later(); await later(); assert.equal(h.took.length, 1); assert.equal(h.timers.length, 0);
  assert.deepEqual([h.mine.list[0].state, h.mine.list[0].version, h.mine.list[0].redo], ['kept', 'v1', false]); assert.match(h.mine.list[0].why, /原來的還在/);
});

test('issue 1857: a house that was not made can be pressed, and says why', async () => {
  const h = block([{ id: A, state: 'failed', name: '燈塔', why: '不放別人的角色' }], {}), c = createCompany({ mine: h.mine }), pick = t => c.choose(c.view.options.findIndex(o => o.text === t));
  c.enter(); await pick('我的街區'); assert.equal(c.view.options[0].side, '沒蓋成'); assert.equal(c.view.options[0].lacks, undefined); await pick('燈塔'); assert.equal(c.view.warning, '不放別人的角色');
});
