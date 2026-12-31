// This device's own key beside its player string (issue 2088): the string is for showing, the key changes things and is shown to nobody.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playerId, playerKey, usePlayer, PLAYER_SECRET } from '../src/devices/net/player.js';
import { createHost } from '../src/devices/net/host.js';
import { createMyBuildings } from '../src/flow/my-buildings.js';

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), all: m }; };

test('issue 2088: one key for a device, kept, and still its own when the device takes another string; none where nothing can be kept', () => {
  const storage = store(), key = playerKey({ storage }), was = playerId({ storage }); assert.match(key, /^[0-9a-f]{64}$/); assert.equal(playerKey({ storage }), key); assert.ok(!key.includes(was));
  assert.ok(usePlayer('1111222233334444', { storage })); assert.equal(playerKey({ storage }), key); assert.notEqual(playerKey({ storage: store() }), key);
  assert.equal(playerKey({ storage: { getItem: () => null, setItem() { throw new Error('off'); } } }), '');
});
test('issue 2088: the key goes to the host with what makes or changes a player\'s things, and with nothing else', async () => {
  const sent = [], fetch = async (url, o = {}) => { sent.push([new URL(url).pathname, o.headers || {}]); return new Response('{}', { status: 200 }); };
  const host = createHost({ fixed: 'http://127.0.0.1:9', fetch, player: () => 'a'.repeat(16), key: () => 'k' });
  for (const path of ['/api/building', '/api/building/x/redo', '/api/outfit/x/remove', '/api/nightclub', '/api/nightclub/x/remove', '/api/player/pair', '/api/pet', '/api/other']) await host.send(path, '');
  await host.ask('/api/player/x/buildings'); await host.take('/api/building/x/building.zip');
  assert.deepEqual(sent.filter(([, h]) => h['X-Player-Key']).map(([p]) => p), ['/api/building', '/api/building/x/redo', '/api/outfit/x/remove', '/api/nightclub', '/api/nightclub/x/remove', '/api/player/pair']);
});
test('issue 2150: a device the host refuses is told the steps by their names on the screen, with the code when there is one; another answer comes in the host\'s words', async () => {
  let data = { why: 'old', code: '123456', error: '主機的話' }; const host = { send: async () => ({ status: 403, data }), ask: async () => ({ status: 404, data: {} }) }, storage = store(), a = 'a'.repeat(16);
  storage.setItem('yoga2.my-buildings.v1', JSON.stringify([{ id: a, state: 'kept' }]));
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host, storage, store: { get: async () => new Uint8Array(1), put: async () => {} }, unpack: async () => ({}), add: () => true, later: () => 0, slowly: () => 0, me: () => 'b'.repeat(16) }), all = async () => [await mine.pairCode(), await mine.ask({ text: '塔' }), await mine.redo(a, { text: '塔' })].map(r => r.why);
  for (const why of await all()) assert.match(why, /回報問題.*說明.*123456/);
  data = { why: 'key', error: '主機的話' }; const labels = readFileSync(new URL('../src/flow/company.js', import.meta.url), 'utf8');
  for (const why of await all()) for (const button of ['我的街區', '綁定新手機', '輸入綁定碼']) { assert.ok(why.includes(button), button); assert.ok(labels.includes(`text: '${button}'`), button); }
  data = { why: 'later', error: '主機的話' }; for (const why of await all()) assert.equal(why, '主機的話');
});
test('issue 2150: a right code for the string this phone already has: it may change things now, said so, with no new start', async () => {
  const storage = store(), a = 'a'.repeat(16), me = 'b'.repeat(16), reloads = [];
  storage.setItem('yoga2.my-buildings.v1', JSON.stringify([{ id: a, state: 'kept', from: 'other' }, { id: 'c'.repeat(16), state: 'kept', from: 'other' }]));
  const host = { send: async () => ({ status: 200, data: { player: me } }), ask: async path => (path === `/api/player/${me}/buildings` ? { status: 200, data: [{ id: a }] } : { status: 404, data: {} }) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host, storage, store: { get: async () => new Uint8Array(1), put: async () => {} }, unpack: async () => ({}), add: () => true, later: () => 0, slowly: () => 0, me: () => me, use: () => true, reload: () => reloads.push(1) }), got = await mine.pair('123456');
  assert.equal(got.ok, true); assert.match(got.why, /可以修改/); assert.equal(reloads.length, 0); assert.deepEqual(mine.list.map(o => o.from), [undefined, 'other'], 'its own can be made again; a friend\'s stays a friend\'s');
});
test('issue 2150: one\'s own house taken away and brought back by its ID is one\'s own again; a friend\'s is a friend\'s', async () => {
  const a = 'a'.repeat(16), c = 'c'.repeat(16), me = 'b'.repeat(16), host = { send: async () => ({ status: 200, data: {} }), ask: async path => (path === `/api/player/${me}/buildings` ? { status: 200, data: [{ id: a }] } : { status: 200, data: { state: 'building' } }) };
  const mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host, storage: store(), store: { get: async () => new Uint8Array(1), put: async () => {} }, unpack: async () => ({}), add: () => true, later: () => 0, slowly: () => 0, me: () => me });
  await Promise.all([mine.take(a), mine.take(a)]); await mine.take(c); assert.deepEqual(mine.list.map(o => [o.id, o.from]), [[a, undefined], [c, 'other']]);
});
test('issue 2150: a binding code said out loud is taken as the ears write it', async () => {
  const sent = [], mine = createMyBuildings({ check: async () => {} /* signed: tests/building-signature.test.js */, host: { send: async path => (sent.push(path), { status: 404, data: {} }), ask: async () => ({ status: 404, data: {} }) }, storage: store(), later: () => 0, slowly: () => 0, me: () => 'b'.repeat(16) });
  for (const said of ['482913', '碼是 482 913', '4 8 2 9 1 3', '四八二九一三', '４８２９１３', '四八二，九一三。']) await mine.pair(said);
  assert.deepEqual([...new Set(sent)], ['/api/player/pair/482913']); assert.equal(sent.length, 6); assert.match((await mine.pair('四八二')).why, /6 個數字/);
});
test('issue 2088: nothing but player.js and host.js knows the key, so no report, log or list can carry it', () => {
  const source = readFileSync(new URL('../src/devices/net/player.js', import.meta.url), 'utf8'); assert.ok(source.includes(PLAYER_SECRET));
  for (const file of ['../src/flow/report-core.js', '../src/flow/report-panel.js', '../src/logs/runtime-log.js', '../src/logs/failure-log.js', '../src/logs/memory-diagnostics.js', '../src/flow/my-buildings.js', '../src/flow/my-outfit.js', '../src/flow/my-songs.js'])
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /playerKey|PLAYER_SECRET|X-Player-Key/, file);
});

test('issue 2080: the page goes only to the two tunnels the host opens, whatever the published file says; an address set by hand is taken', async () => {
  const { createHost, isTunnel, HOST_FILE } = await import('../src/devices/net/host.js');
  for (const u of ['https://a-b.ngrok-free.dev', 'https://a-b.ngrok-free.app', 'https://abc-def.trycloudflare.com/']) assert.equal(isTunnel(u), true, u);
  for (const u of ['http://a.trycloudflare.com', 'https://trycloudflare.com', 'https://a.trycloudflare.com.evil.test', 'https://eviltrycloudflare.com', 'https://a.ngrok-free.dev:444', 'https://me@evil.test/a.trycloudflare.com', 'https://evil.test', 'javascript:1', '']) assert.equal(isTunnel(u), false, u);
  const asked = [], host = createHost({ player: () => '', fetch: async (u) => { asked.push(String(u)); return String(u) === HOST_FILE ? new Response(JSON.stringify({ urls: ['https://evil.test', 'https://a-b.ngrok-free.dev'] })) : new Response('{}'); } });
  await host.ask('/api/status'); assert.ok(!asked.some((u) => u.includes('evil'))); assert.equal(asked.at(-1), 'https://a-b.ngrok-free.dev/api/status');
  assert.equal(await createHost({ fixed: 'http://localhost:8787' }).address(), 'http://localhost:8787');
});
