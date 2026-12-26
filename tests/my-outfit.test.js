// 我的造型 (the person, 2026-12-18: 「全自動、從人上傳圖片到生成新的GLB給他」「使用者會產生一個random 64bits的ID…只有使用者知道的URL link (ID),才可以下載」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMyOutfit, MY_OUTFIT_KEY } from '../src/flow/my-outfit.js';
import { createHost } from '../src/devices/net/host.js';
import { createClothes } from '../src/coach/model/clothes.js';
import { COACHES, MINE, callCoach, coachNow, coachUnder } from '../src/coach/model/coaches.js';
import { withWear, wearOf } from '../scripts/coach/glb-wear.mjs';

const memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });
const make = ({ states = ['queued', 'working', 'done'], storage = memory(), status = 202 } = {}) => {
  const did = [], timers = [];
  const host = { send: async (path, body, headers) => { did.push(['send', path, headers['X-Outfit-Id'], headers['X-Outfit-Coach']]); return { status, data: {} }; }, ask: async path => { did.push(['ask', path]); return { status: 200, data: { state: states.shift() || 'done' } }; }, take: async path => { if (path.endsWith('/thumb.jpg')) return new Uint8Array([1]); did.push(['take', path]); return new Uint8Array([1, 2]); } };
  const mine = createMyOutfit({ base: () => 'man', host, pick: async () => new Blob(['x']), save: async () => 'download', net: { get: async url => { did.push(['ref', url.replace(/^.*coaches\//, '').replace(/\?.*/, '')]); return new Uint8Array([1]); } },
    clothes: { forget: () => did.push(['forget']) }, change: { use: async (glb, name, { before } = {}) => { before?.(); did.push(['use', name, glb.byteLength ?? glb.size]); } }, storage, later: fn => timers.push(fn) });
  return { mine, did, storage, timers, run: async () => { while (timers.length) await timers.shift()(); } };
};
test('the picture goes up under an ID of 64 random bits made here; when the host is done the GLB is fetched by it and becomes the coach', async () => {
  const a = make(); assert.equal(await a.mine.reference(), true); assert.deepEqual(a.did[0], ['ref', 'man-ref.jpg']);
  assert.equal(await a.mine.upload(), true); const [, path, id, coach] = a.did[1]; assert.equal(path, '/api/outfit'); assert.match(id, /^[0-9a-f]{16}$/); assert.equal(coach, 'man');
  assert.equal(JSON.parse(a.storage.data[MY_OUTFIT_KEY]).id, id); assert.equal(a.mine.view.state, 'sent'); assert.equal(await a.mine.upload(), false, 'one at a time');
  await a.run(); assert.deepEqual(a.did.slice(-3), [['take', `/api/outfit/${id}/coach.glb`], ['forget'], ['use', `阿中${MINE}`, 2]], 'what was chosen before is put away: issue 1013, the new clothes were under them'); assert.equal(a.mine.view.state, 'worn');
  const b = make(); await b.mine.upload(); assert.notEqual(b.did[0][2], id, 'another ID each time');
});
test('made while the player is busy: not worn in the middle of a lesson or a show, but at the first free moment', async () => {
  let busy = true; const a = make({ states: ['done', 'done'] }); const mine = createMyOutfit({ host: { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: { state: 'done' } }), take: async () => new Uint8Array([1]) }, pick: async () => new Blob(['x']),
    change: { use: async () => a.did.push(['use']) }, storage: a.storage, free: () => !busy, later: fn => a.timers.push(fn) });
  await mine.upload(); await a.timers.shift()(); assert.equal(a.did.length, 0); assert.match(mine.view.line, /結束就換上/); assert.equal(mine.view.state, 'sent');
  busy = false; await a.timers.shift()(); assert.deepEqual(a.did, [['use']]); assert.equal(mine.view.state, 'worn');
});
test('back later: what was sent is remembered, looked for again, and a failure is told with its reason', async () => {
  const a = make({ states: ['working'] }); await a.mine.upload(); const again = make({ storage: a.storage, states: ['done'] }); assert.equal(again.mine.view.state, 'sent'); again.mine.watch(); await again.run(); assert.equal(again.did.at(-1)[0], 'use');
  const lost = make({ storage: memory({ [MY_OUTFIT_KEY]: JSON.stringify({ id: 'a'.repeat(16), coach: 'luna', state: 'sent' }) }), states: [] }); lost.did.length = 0;
  Object.assign(lost, make({ storage: lost.storage })); const failed = createMyOutfit({ host: { ask: async () => ({ status: 200, data: { state: 'failed', why: '圖裡沒有看到新的衣服' } }) }, storage: lost.storage, later: () => {} });
  assert.equal(await failed.look(), true); assert.equal(failed.view.state, 'failed'); assert.match(failed.view.line, /沒有看到新的衣服/);
  const full = make({ status: 429 }); assert.equal(await full.mine.upload(), false); assert.match(full.mine.view.line, /太多人/); assert.equal(full.mine.view.state, 'none');
});
test('the host: its address is read anew when it does not answer (its tunnel started again)', async () => {
  const asked = []; let url = 'https://one.trycloudflare.com';
  const host = createHost({ atob: s => Buffer.from(s, 'base64').toString('binary'), fetch: async (u, o) => { asked.push(String(u)); if (String(u).includes('report-url.json')) return { ok: true, json: async () => ({ content: Buffer.from(JSON.stringify({ url })).toString('base64') }) }; if (!String(u).startsWith(url)) throw new TypeError('Load failed'); return { status: 200, ok: true, json: async () => ({ state: 'queued' }) }; } });
  assert.equal((await host.ask('/api/outfit/x')).data.state, 'queued'); url = 'https://two.trycloudflare.com'; assert.equal((await host.ask('/api/outfit/x')).status, 200); assert.ok(asked.at(-1).startsWith('https://two.'));
  assert.equal(await createHost({ fixed: 'http://127.0.0.1:8790/' }).address(), 'http://127.0.0.1:8790');
});
test('a GLB with new pictures: only those change, the rest of its bytes stay where they belong', async () => {
  const { withImages } = await import('../scripts/coach/bake-wear.mjs'), views = [Buffer.from('ABCDEFG'), Buffer.from('mesh-data-123'), Buffer.from('PICTURE2')];
  let at = 0; const bufferViews = views.map(v => { const pad = (4 - at % 4) % 4; at += pad; const out = { buffer: 0, byteOffset: at, byteLength: v.length }; at += v.length; return out; });
  const bin = Buffer.alloc(Math.ceil(at / 4) * 4); bufferViews.forEach((v, i) => views[i].copy(bin, v.byteOffset));
  const text = JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews, images: [{ bufferView: 0, mimeType: 'image/png' }, { bufferView: 2, mimeType: 'image/jpeg' }] }), json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + 8 + bin.length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const made = withImages(Buffer.concat([head, json, bh, bin]), { 1: { mime: 'image/jpeg', data: Buffer.from('NEW-PICTURE-LONGER').toString('base64') } });
  assert.equal(made.readUInt32LE(8), made.length); const long = made.readUInt32LE(12), j = JSON.parse(made.subarray(20, 20 + long)), b = made.subarray(28 + long);
  const view = i => b.subarray(j.bufferViews[i].byteOffset, j.bufferViews[i].byteOffset + j.bufferViews[i].byteLength).toString();
  assert.deepEqual([view(0), view(1), view(2)], ['ABCDEFG', 'mesh-data-123', 'NEW-PICTURE-LONGER']); for (const v of j.bufferViews) assert.equal(v.byteOffset % 4, 0); assert.equal(j.buffers[0].byteLength, b.length);
});
test('the GLB carries its clothes: written into its notes, read back, and put on when it comes', async () => {
  const text = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [], extras: { kept: 1 } }] }), json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4)), bin = Buffer.alloc(8, 7), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + 8 + bin.length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16); const chunk = Buffer.alloc(8); chunk.writeUInt32LE(bin.length, 0); chunk.writeUInt32LE(0x004e4942, 4);
  const made = withWear(Buffer.concat([head, json, chunk, bin]), { coach: 'luna', top: { kind: 'top', hem: .1, picture: 'AAAA' } }); assert.equal(made.readUInt32LE(8), made.length); assert.equal(made.readUInt32LE(12) % 4, 0); assert.equal(wearOf(made).top.hem, .1); assert.deepEqual(made.subarray(-8), bin);
  const did = [], clothes = createClothes({ storage: memory(), decode: async () => ({}), dress: () => ({ wear: (kind, g) => did.push([kind, g?.hem ?? null]) }), net: { get: async () => 1 } });
  await clothes.arrive({ userData: { yoga2Wear: wearOf(made) } }); assert.deepEqual(did, [['top', .1]]);
  const [first] = clothes.all('top'); await clothes.wear('top', first.id); await clothes.wear('top', null); assert.deepEqual(did.at(-1), ['top', .1], '原本的衣服 is what her file brought');
});
test('a coach in clothes of one’s own keeps the coach’s name; every coach has its reference picture', () => {
  assert.equal(coachNow(`Luna${MINE}`), null); assert.equal(coachUnder(`Luna${MINE}`).id, 'luna'); assert.equal(coachUnder('mine.glb'), null); assert.equal(callCoach(`阿橘${MINE}`), '阿橘'); callCoach(null);
  const ref = JSON.parse(readFileSync('scripts/coach/reference.json', 'utf8'));
  for (const c of COACHES.filter(c => c.ready)) { assert.ok(readFileSync(`public/coaches/${c.id}-ref.jpg`).length < 200_000, c.id); assert.equal(ref[c.id].box.length, 4); for (const j of ['neck_1', 'left_hand', 'right_foot']) assert.equal(ref[c.id].joints[`${j}_joint`].length, 3, `${c.id} ${j}`); }
});

test('coach confirmation and figure scripts actually apply the outfit embedded in the GLB', () => {
  for (const path of ['scripts/coach.mjs', 'scripts/coach/figure.mjs']) {
    const text = readFileSync(path, 'utf8');
    assert.match(text, /createClothes/);
    assert.match(text, /await clothes\.arrive\(model\)/);
  }
});

test('issue 1118: 「我有做GLB怎麼沒得選」: each one made for this device is listed in 我的造型 and chosen again from the host by its ID', async () => {
  const { createMyOutfit, MADE_KEY, MY_OUTFIT_KEY } = await import('../src/flow/my-outfit.js'); const { createWardrobe } = await import('../src/flow/wardrobe.js');
  const store = new Map([[MY_OUTFIT_KEY, JSON.stringify({ base: 'luna', id: 'a'.repeat(16), state: 'worn' })]]), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const asked = [], worn = []; let current = 'Luna・我的造型';
  const host = { ask: async () => ({ status: 200, data: { state: 'done' } }), take: async path => { if (path.endsWith("/thumb.jpg")) return new Uint8Array([1]); asked.push(path); if (path.includes('c'.repeat(16))) throw new Error('HTTP 404'); return new Uint8Array([1]); } };
  const change = { use: async (glb, name) => { worn.push(name); current = name; return true; } };
  const mine = createMyOutfit({ host, storage, change, later: () => {} });
  assert.deepEqual(mine.made.map(o => [o.id, o.number, o.worn]), [['a'.repeat(16), 1, true]], 'the one worn before there was a list is in it');
  store.set(MADE_KEY, JSON.stringify([{ id: 'b'.repeat(16), coach: 'man' }, { id: 'a'.repeat(16), coach: 'luna' }, { id: 'c'.repeat(16), coach: 'orange' }]));
  const m2 = createMyOutfit({ host, storage, change, later: () => {} }), w = createWardrobe({ mine: m2, current: () => current, change });
  w.enter(); await w.choose(w.view.options.findIndex(o => o.text === '我的造型'));
  assert.deepEqual(w.view.options.slice(0, 3).map(o => [o.text, o.side ?? o.lacks]), [['造型 3', '阿中'], ['造型 2', '穿著'], ['造型 1', '阿橘']]);
  assert.equal(await m2.again('b'.repeat(16)), true); assert.deepEqual(worn, ['阿中・我的造型']); assert.equal(asked.at(-1), `/api/outfit/${'b'.repeat(16)}/coach.glb`);
  assert.equal(await m2.again('c'.repeat(16)), false); assert.match(m2.view.line, /已經沒有這一套/); assert.equal(m2.made.length, 2, 'one the host has no more leaves the list');
});
test('issue 1087: 「輸入別人的 string 就可以拿他的東西」: a string lists its 造型 in the Cosplay 館, a tap puts one on; those made before owners are claimed once', async () => {
  const { createMyOutfit, MADE_KEY } = await import('../src/flow/my-outfit.js'); const { createWardrobe } = await import('../src/flow/wardrobe.js');
  const store = new Map([[MADE_KEY, JSON.stringify([{ id: 'a'.repeat(16), coach: 'luna' }, { id: 'b'.repeat(16), coach: 'man', claimed: true }])]]), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const sent = [], asked = [], worn = []; let current = null;
  const host = { send: async path => { sent.push(path); return { status: 200, data: { owner: true } }; },
    ask: async path => { asked.push(path); return { status: 200, data: path.includes('gkmike') ? [{ id: 'd'.repeat(16), coach: 'orange' }, { id: 'nope' }] : [] }; }, take: async () => new Uint8Array([1]) };
  const change = { use: async (glb, name) => { worn.push(name); current = name; return true; } };
  const mine = createMyOutfit({ host, storage, change, later: () => {} }), w = createWardrobe({ mine, current: () => current, change });
  w.enter(); await w.choose(w.view.options.findIndex(o => o.text === '我的造型')); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(sent, [`/api/outfit/${'a'.repeat(16)}/claim`], 'only the one not claimed yet'); assert.equal(JSON.parse(store.get(MADE_KEY))[0].claimed, true);
  await w.choose(w.view.options.findIndex(o => o.text === '看別人的造型'));
  assert.ok(w.view.write, 'a box to write the string in'); assert.equal(w.heard('nobody here!'), '好，我去主機找。'); await new Promise(r => setTimeout(r, 0)); assert.match(w.view.warning, /不是一個字串/);
  await w.choose(w.view.options.findIndex(o => o.text === '看別人的造型')); w.heard('gkmike'); await new Promise(r => setTimeout(r, 0));
  assert.equal(asked.at(-1), '/api/player/gkmike/outfits'); assert.match(w.view.ask, /gkmike 的造型/);
  assert.deepEqual(w.view.options.map(o => [o.text, o.side ?? o.lacks ?? null]), [['造型 1', '阿橘'], ['回上一頁', null]], 'a bad ID from the host is left out');
  assert.equal(await w.choose(0), true); assert.deepEqual(worn, ['阿橘・我的造型']);
  const kept = JSON.parse(store.get(MADE_KEY)); assert.equal(kept[0].id, 'd'.repeat(16)); assert.equal(kept[0].claimed, 'other', 'joins 我的造型, never claimed as this player\'s');
  assert.equal(w.heard('again'), null, 'not listening any more');
});
test('issue 2150: a friend\'s 造型 on its way, and one that could not be fetched, are told on the friend\'s own list', async () => {
  const { createMyOutfit } = await import('../src/flow/my-outfit.js'), { createWardrobe } = await import('../src/flow/wardrobe.js'), store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, later = () => new Promise(r => setTimeout(r, 0));
  let fail; const host = { send: async () => ({ status: 200, data: {} }), ask: async path => ({ status: 200, data: path.includes('gkmike') ? [{ id: 'd'.repeat(16), coach: 'orange' }] : [] }), take: path => (path.endsWith('.glb') ? new Promise((_, no) => { fail = no; }) : Promise.reject(new Error('off'))) };
  const change = { use: async () => true }, mine = createMyOutfit({ host, storage, change, later: () => {} }), w = createWardrobe({ mine, change }), tap = t => w.choose(w.view.options.findIndex(o => o.text === t));
  w.enter(); await tap('我的造型'); await tap('看別人的造型'); w.heard('gkmike'); await later(); const done = tap('造型 1'); await later(); assert.match(w.view.warning, /拿這套造型中/);
  fail(new Error('off')); assert.equal(await done, false); assert.match(w.view.warning, /沒有拿回來/);
});
test('ngrok (「Add ngrok」): requests to an ngrok address carry the header that skips its warning page; others do not', async () => {
  const { createHost, hostHeaders } = await import('../src/devices/net/host.js');
  assert.deepEqual(hostHeaders('https://calm-otter-1.ngrok-free.app'), { 'ngrok-skip-browser-warning': '1' }); assert.deepEqual(hostHeaders('https://a-b.trycloudflare.com'), {}); assert.deepEqual(hostHeaders('nonsense'), {});
  const seen = []; const host = createHost({ fixed: 'https://calm-otter-1.ngrok-free.app/', player: () => 'a'.repeat(16), fetch: async (url, o) => { seen.push([url, o.headers]); return new Response('{}', { status: 200 }); } });
  await host.ask('/api/status'); await host.send('/api/x', '', { 'X-Outfit-Id': '1' });
  assert.deepEqual(seen, [['https://calm-otter-1.ngrok-free.app/api/status', { 'ngrok-skip-browser-warning': '1' }], ['https://calm-otter-1.ngrok-free.app/api/x', { 'ngrok-skip-browser-warning': '1', 'X-Player-Id': 'a'.repeat(16), 'X-Outfit-Id': '1' }]]);
});
test('two tunnels (「2 tunnels, cloud flare and ngrok」): ngrok first; when it does not answer, the Cloudflare one; an older host with url only still works', async () => {
  const { createHost } = await import('../src/devices/net/host.js'); const file = j => ({ ok: true, json: async () => ({ content: Buffer.from(JSON.stringify(j)).toString('base64') }) });
  let published = { url: 'https://calm-otter-1.ngrok-free.app', urls: ['https://calm-otter-1.ngrok-free.app', 'https://a-b.trycloudflare.com'] }, ngrokUp = false; const asked = [];
  const host = createHost({ atob: s => Buffer.from(s, 'base64').toString('binary'), player: () => '', fetch: async u => { u = String(u); if (u.includes('report-url.json')) return file(published); asked.push(u);
    if (u.includes('ngrok') && !ngrokUp) throw new TypeError('Failed to fetch'); return new Response('{"ok":1}', { status: 200 }); } });
  assert.equal((await host.ask('/api/status')).status, 200); assert.deepEqual(asked, ['https://calm-otter-1.ngrok-free.app/api/status', 'https://a-b.trycloudflare.com/api/status']);
  ngrokUp = true; asked.length = 0; await host.ask('/api/status'); assert.deepEqual(asked, ['https://calm-otter-1.ngrok-free.app/api/status']);
  const old = createHost({ atob: s => Buffer.from(s, 'base64').toString('binary'), player: () => '', fetch: async u => (String(u).includes('report-url.json') ? file({ url: 'https://c-d.trycloudflare.com' }) : new Response('{}', { status: 200 })) });
  assert.equal(await old.address(), 'https://c-d.trycloudflare.com');
});
test('「我的造型？cywang」: 我的造型 also lists what the host has under this player\'s string (made on another phone or before the list)', async () => {
  const { createMyOutfit, MADE_KEY } = await import('../src/flow/my-outfit.js');
  const store = new Map([[MADE_KEY, JSON.stringify([{ id: 'a'.repeat(16), coach: 'luna', claimed: true }])]]), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const asked = []; let drawn = 0;
  const host = { send: async () => ({ status: 200, data: {} }), ask: async path => { asked.push(path); return { status: 200, data: [{ id: 'b'.repeat(16), coach: 'orange' }, { id: 'a'.repeat(16), coach: 'luna' }, { id: 'c'.repeat(16), coach: 'luna' }] }; } };
  const mine = createMyOutfit({ host, storage, later: () => {}, player: () => 'f'.repeat(16), changed: () => drawn++ });
  mine.watch(); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked, [`/api/player/${'f'.repeat(16)}/outfits`]);
  assert.deepEqual(mine.made.map(o => [o.id[0], o.coach]), [['a', 'Luna'], ['c', 'Luna'], ['b', '阿橘']], 'the ones here first, then the host\'s newest first; none twice'); assert.ok(drawn > 0);
});
test('issue 1147: 看別人的造型: each small picture is fetched once and all of them stay; only one\'s own are kept on the device', async () => {
  const { createMyOutfit, MADE_KEY } = await import('../src/flow/my-outfit.js');
  const mineId = 'a'.repeat(16), theirs = ['b', 'c', 'd'].map(x => x.repeat(16)), taken = [];
  const store = new Map([[MADE_KEY, JSON.stringify([{ id: mineId, coach: 'luna' }])]]), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let mine, list = []; const draw = () => { list = theirs.map(id => mine.picture(id)); void mine.made; };
  mine = createMyOutfit({ host: { take: async path => { taken.push(path); return new Uint8Array([1]); }, ask: async () => ({ status: 200, data: [] }), send: async () => ({ status: 200, data: {} }) }, storage, later: () => {}, changed: () => { if (taken.length < 20) draw(); } });
  draw(); await new Promise(r => setTimeout(r, 20)); assert.equal(taken.length, 4, taken.join()); assert.ok(list.every(Boolean));
  assert.deepEqual([...store].filter(([k]) => /picture/i.test(k)).map(([, v]) => Object.keys(JSON.parse(v))), [[mineId]]);
});
test('issue 1146 「不滿意的要移除」 and 1147 「造型要給小圖」: one taken off stays off; each has the host\'s small picture', async () => {
  const { createMyOutfit, MADE_KEY } = await import('../src/flow/my-outfit.js');
  const a = 'a'.repeat(16), b = 'b'.repeat(16);
  const store = new Map([[MADE_KEY, JSON.stringify([{ id: a, coach: 'luna', claimed: true }, { id: b, coach: 'luna', claimed: true }])]]), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const sent = [], taken = [];
  const host = { send: async path => { sent.push(path); return { status: 200, data: {} }; }, ask: async () => ({ status: 200, data: [{ id: a, coach: 'luna' }, { id: b, coach: 'luna' }] }), take: async path => { taken.push(path); return new Uint8Array([0xff, 0xd8, 1]); } };
  const make = () => createMyOutfit({ host, storage, later: () => {}, player: () => 'f'.repeat(16) });
  const mine = make();
  assert.equal(mine.made[0].picture, undefined, 'asked for, not here yet'); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(taken, [`/api/outfit/${a}/thumb.jpg`, `/api/outfit/${b}/thumb.jpg`], 'one at a time, each once');
  assert.equal(mine.made[0].picture, 'data:image/jpeg;base64,/9gB');
  assert.equal(await mine.remove(b), true); assert.deepEqual(sent.at(-1), `/api/outfit/${b}/remove`);
  assert.deepEqual(mine.made.map(o => o.id), [a]);
  const later = make(); later.watch(); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(later.made.map(o => o.id), [a], 'not put back from the host\'s list'); assert.equal(later.made[0].picture, 'data:image/jpeg;base64,/9gB', 'kept, not fetched again'); assert.equal(taken.length, 2);
});

test('the iPhone self-test, 2026-12-20 (「every file from inside the app」 failed on the look-up of the host): calls to our host are known as such, nothing else is', async () => {
  const { isHostCall, HOST_FILE } = await import('../src/devices/net/host.js');
  assert.equal(isHostCall(HOST_FILE), true, 'where the host is');
  const host = createHost({ fetch: async () => ({ ok: true, json: async () => ({ content: btoa(JSON.stringify({ urls: ['https://a-b.ngrok-free.dev'] })) }) }), atob: s => Buffer.from(s, 'base64').toString('binary') });
  await host.address();
  assert.equal(isHostCall('https://a-b.ngrok-free.dev/api/status'), true, 'the host itself');
  for (const u of ['https://cdn.example.com/model.glb', 'https://a-b.ngrok-free.dev.evil.com/x', 'https://api.github.com/repos/other/x']) assert.equal(isHostCall(u), false, u);
  const swift = await (await import('node:fs/promises')).readFile('ios/Yoga2/SelfTest.swift', 'utf8'); assert.match(swift, /!window\.__yoga2HostCall\?\.\(r\.name\)/);
});
test('issue 2039: a new picture sent: the one worn stays marked as worn, also when the new one comes to nothing', async () => {
  const A = 'a'.repeat(16), storage = memory({ [MY_OUTFIT_KEY]: JSON.stringify({ base: 'man', id: A, state: 'worn' }) }), states = ['failed'];
  const mine = createMyOutfit({ base: () => 'man', host: { send: async () => ({ status: 202, data: {} }), ask: async p => (/player/.test(p) ? { status: 404 } : { status: 200, data: { state: states[0], why: '圖裡沒有看到新的衣服' } }), take: async () => new Uint8Array([1]) }, pick: async () => new Blob(['x']), storage, later: () => {}, player: () => '' });
  const worn = () => mine.made.find(o => o.id === A)?.worn; assert.equal(worn(), true); assert.equal(await mine.upload(), true); assert.equal(worn(), true); assert.equal(mine.view.state, 'sent'); assert.equal(mine.base, 'man'); assert.equal(await mine.upload(), false, 'one at a time');
  assert.equal(await mine.look(), true); assert.equal(worn(), true); assert.equal(mine.view.state, 'worn'); assert.match(mine.view.line, /沒有看到新的衣服/);
});
test('issue 2039: a photo the browser cannot open (HEIC in Chrome on a computer): 我的造型, 寵物店 and 建築公司 say so, and nothing is sent', async () => {
  const { createPetShop } = await import('../src/flow/pet-shop.js'), { createCompany } = await import('../src/flow/company.js'), { UNREADABLE } = await import('../src/devices/display/pick-picture.js');
  const sent = [], pick = async () => { throw Object.assign(new Error('the picture could not be opened'), { unreadable: true }); };
  const mine = createMyOutfit({ host: { send: async () => { sent.push('outfit'); } }, pick, storage: memory(), later: () => {}, onFailure: () => sent.push('failure') }); assert.equal(await mine.upload(), false); assert.equal(mine.view.line, UNREADABLE);
  const shop = createPetShop({ pets: { list: [], room: 4, town: [], ask: async () => { sent.push('pet'); return { ok: true }; }, watch() {} }, pick }); shop.enter(); assert.equal(await shop.choose(0), false); assert.equal(shop.view.warning, UNREADABLE);
  const c = createCompany({ mine: { list: [], room: 16, me: '1'.repeat(16), ask: async () => ({ ok: true }), watch() {} }, pick }); c.enter(); assert.equal(await c.choose(1), false); assert.equal(c.view.warning, UNREADABLE); assert.deepEqual(sent, []); assert.match(UNREADABLE, /打不開.*JPG/);
});

test('issue 2150: a 造型 that is made is not put on in the middle of a lesson begun while it came down, or while she answers a question in one', async () => {
  let busy = false, came; const timers = [], did = [], lines = [], take = () => new Promise(done => { did.push('take'); came = () => done(new Uint8Array([1])); });
  const mine = createMyOutfit({ host: { ask: async path => (/outfit\//.test(path) ? { status: 200, data: { state: 'done' } } : { status: 404, data: {} }), take, send: async () => ({ status: 200 }) }, change: { use: async () => { did.push('use'); return true; } },
    storage: memory({ [MY_OUTFIT_KEY]: JSON.stringify({ id: 'a'.repeat(16), coach: 'luna', state: 'sent' }) }), free: () => !busy, later: fn => timers.push(fn), changed: () => lines.push(mine.view.line) });
  mine.watch(); const first = timers.shift()(); while (!came) await new Promise(r => setTimeout(r, 0)); busy = true; came(); await first;
  assert.deepEqual(did, ['take'], 'the lesson that began meanwhile keeps its coach'); assert.equal(mine.view.line, '新造型做好了，這一段結束就換上。'); assert.equal(mine.view.state, 'sent');
  await timers.shift()(); assert.deepEqual(did, ['take']); busy = false; await timers.shift()(); assert.deepEqual(did, ['take', 'use'], 'the first free moment, and not downloaded twice'); assert.equal(mine.view.state, 'worn');
  const { readFileSync } = await import('node:fs'), free = new Function('freeNow', 'pause', `return ${readFileSync(new URL('../src/app.js', import.meta.url), 'utf8').match(/createMyOutfit\(\{ clothes, free: (.+?), base:/)[1]}`), at = (free_, ...reasons) => free(() => free_, { reasons })();
  assert.equal(at(true), true); assert.equal(at(false), false); assert.equal(at(true, 'hearing'), false, 'a question stops the lesson, it does not end it'); assert.equal(at(true, 'menu'), false);
});
test('issue 2150: the page opened, or the Cosplay 館 entered, sends nobody\'s player string to the host: only 我的造型 does (privacy.html: 「你自己選擇使用時才送到主機」); one being made is still looked for', async () => {
  const { createMyOutfit, MY_OUTFIT_KEY } = await import('../src/flow/my-outfit.js'), { createWardrobe } = await import('../src/flow/wardrobe.js'), { readFileSync } = await import('node:fs');
  const make = store => { const asked = [], timers = [], storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }; return { asked, timers, mine: createMyOutfit({ storage, player: () => 'f'.repeat(16), later: f => timers.push(f), host: { send: async p => { asked.push(p); return { status: 200, data: {} }; }, ask: async p => { asked.push(p); return { status: 200, data: p.endsWith('/outfits') ? [] : { state: 'queued' } }; } } }) }; };
  const settle = async t => { for (let i = 0; i < 3; i++) { await t.shift()?.(); await new Promise(r => setTimeout(r, 0)); } };
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), atStart = /myOutfit\.watch\((.*?)\); myBuildings\.watch/.exec(app)[1];
  const a = make(new Map()); a.mine.watch(...(atStart ? [JSON.parse(atStart)] : [])); await settle(a.timers); assert.deepEqual(a.asked, [], 'opened');
  const room = createWardrobe({ mine: a.mine }); room.enter(); await settle(a.timers); assert.deepEqual(a.asked, [], 'in the room');
  await room.choose(room.view.options.find(o => o.text === '我的造型').index); await settle(a.timers); assert.deepEqual(a.asked, [`/api/player/${'f'.repeat(16)}/outfits`], '我的造型 opened');
  const b = make(new Map([[MY_OUTFIT_KEY, JSON.stringify({ id: 'a'.repeat(16), coach: 'luna', state: 'sent' })]])); b.mine.watch(...(atStart ? [JSON.parse(atStart)] : [])); await settle(b.timers); assert.ok(b.asked.length && b.asked.every(p => p === `/api/outfit/${'a'.repeat(16)}`));
});

test('issue 2436: 「存參考圖」 is the coach there is now: each picture was drawn from the very GLB the app has', async () => {
  const { createHash } = await import('node:crypto'), ref = JSON.parse(readFileSync('scripts/coach/reference.json', 'utf8'));
  for (const c of COACHES.filter(c => c.ready)) assert.equal(ref[c.id].glb, createHash('sha256').update(readFileSync(c.file ? `public/coaches/${c.file}` : 'public/models/luna-v2.glb')).digest('hex'), `${c.id}: draw it again: node scripts/coach/reference.mjs`);
});
