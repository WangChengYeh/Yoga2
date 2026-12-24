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
  for (const path of ['/api/building', '/api/building/x/redo', '/api/outfit/x/remove', '/api/player/pair', '/api/pet', '/api/other']) await host.send(path, '');
  await host.ask('/api/player/x/buildings'); await host.take('/api/building/x/building.zip');
  assert.deepEqual(sent.filter(([, h]) => h['X-Player-Key']).map(([p]) => p), ['/api/building', '/api/building/x/redo', '/api/outfit/x/remove', '/api/player/pair']);
});
test('issue 2088: a device the host does not know is told what to do, in the host\'s words', async () => {
  const says = '請把確認碼 123456 告訴我們', host = { send: async () => ({ status: 403, data: { why: 'old', error: says } }), ask: async () => ({ status: 404, data: {} }) }, storage = store();
  storage.setItem('yoga2.buildings.v1', JSON.stringify([{ id: 'a'.repeat(16), state: 'kept' }]));
  const mine = createMyBuildings({ host, storage, later: () => 0, slowly: () => 0, me: () => 'b'.repeat(16) });
  assert.equal((await mine.pairCode()).why, says); assert.equal((await mine.ask({ text: '塔' })).why, says);
});
test('issue 2088: nothing but player.js and host.js knows the key, so no report, log or list can carry it', () => {
  const source = readFileSync(new URL('../src/devices/net/player.js', import.meta.url), 'utf8'); assert.ok(source.includes(PLAYER_SECRET));
  for (const file of ['../src/flow/report-core.js', '../src/flow/report-panel.js', '../src/logs/runtime-log.js', '../src/logs/failure-log.js', '../src/logs/memory-diagnostics.js', '../src/flow/my-buildings.js', '../src/flow/my-outfit.js'])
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
