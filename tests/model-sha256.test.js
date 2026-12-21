// #1596 「網頁版模型片段只檢查大小，不比對 sha256」: a download is checked once against the manifest's sha256.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSha256 } from '../src/devices/net/sha256.js';
import { cachedModel, corruptModel } from '../src/devices/net/model-file.js';

test('createSha256 fed in pieces equals the whole hash', () => {
  for (const n of [0, 55, 56, 64, 65, 1000]) {
    const b = new Uint8Array(n).map((_, i) => (i * 31) & 255), s = createSha256(); s.update(b.subarray(0, 7)); s.update(b.subarray(7));
    assert.equal(s.hex(), createHash('sha256').update(b).digest('hex'), String(n));
  }
});

function fakeCaches() { const m = new Map(); const cache = { match: async k => m.get(String(k?.url || k)) || undefined, put: async (k, r) => { m.set(String(k?.url || k), new Response(await r.arrayBuffer())); }, delete: async k => m.delete(String(k?.url || k)) }; return { caches: { open: async () => cache }, m }; }
const bytes = new Uint8Array(3000).map((_, i) => i & 255);
const fetch = async () => new Response(bytes, { status: 200, headers: { 'content-length': String(bytes.length) } });

test('a download whose sha256 matches is kept; one that does not is deleted and called corrupt', async () => {
  const good = { url: 'https://m.test/a.litertlm', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), label: 'A' };
  const notes = [];
  const blob = await cachedModel(good, { ...fakeCaches(), fetch, allowDownload: true, partBytes: 1 << 20, storage: null, note: n => notes.push(n.cache) });
  assert.equal(blob.size, bytes.length); assert.ok(notes.includes('checked'));
  const bad = { ...good, url: 'https://m.test/b.litertlm', sha256: '0'.repeat(64) }, c = fakeCaches();
  await assert.rejects(cachedModel(bad, { ...c, fetch, allowDownload: true, partBytes: 1 << 20, storage: null }), e => corruptModel(e) && e.corrupt === true);
  assert.equal([...c.m.keys()].length, 0, 'its pieces are gone');
});
