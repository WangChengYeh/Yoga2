// Issue 2080: a player's building is code from the network; the page runs it only when we signed it and nobody changed it since.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readZip } from '../src/devices/code/bundle.js';
import { KEYS, NOT_SIGNED, SIGNATURE, checkSigned } from '../src/devices/code/signed.js';
import { createMyBuildings, MY_BUILDINGS_KEY } from '../src/flow/my-buildings.js';
import { signedZip, storedZip } from '../scripts/building-pack.mjs';
import { makeKey, publicJwk, signBytes } from '../scripts/building-key.mjs';

const dir = mkdtempSync(join(tmpdir(), 'building-key-')), ours = join(dir, 'ours.pem'), theirs = join(dir, 'theirs.pem'); makeKey(ours); makeKey(theirs);
test.after(() => rmSync(dir, { recursive: true, force: true }));
const ID = '0123456789abcdef', keys = [publicJwk(ours)], bytes = t => Buffer.from(t);
const files = (code = 'export default 1;', id = ID) => [['manifest.json', bytes(JSON.stringify({ id: `own-${id.slice(0, 8)}`, name: '燈塔' }))], ['levels/own-01234567.js', bytes(code)]];
const check = async (zip, id = ID) => checkSigned(await readZip(zip), id, { keys });
const refused = { code: 'NOT_SIGNED' };

test('issue 2080: signed by us and unchanged it passes; unsigned, signed by another, changed, added to, or another request\'s it does not', async () => {
  await check(await signedZip(files(), ours));
  await assert.rejects(check(storedZip(files())), refused, 'no signature'); await assert.rejects(check(await signedZip(files(), theirs)), refused, 'another\'s key');
  const good = await readZip(await signedZip(files(), ours)), again = change => { const m = new Map(good); change(m); return storedZip([...m].map(([n, b]) => [n, Buffer.from(b)])); };
  await check(again(() => {}));
  await assert.rejects(check(again(m => m.set('levels/own-01234567.js', bytes('export default 2;')))), refused, 'changed'); await assert.rejects(check(again(m => m.set('shows/more.js', bytes('')))), refused, 'a file more');
  await assert.rejects(check(again(m => m.delete('levels/own-01234567.js'))), refused, 'a file less'); await assert.rejects(check(again(m => m.set(SIGNATURE, bytes('{')))), refused, 'not a signature');
  await assert.rejects(check(await signedZip(files(), ours), 'ffffffffffffffff'), refused, 'one of ours, for another request');
  await assert.rejects(checkSigned(good, ID, { keys, subtle: null }), refused, 'where nothing can be checked, nothing is run');
});
const town = ({ zip, kept = new Map(), list = [], version = 'v2' }) => {
  const data = { [MY_BUILDINGS_KEY]: JSON.stringify(list) }, timers = [], added = [], failures = [], taken = [];
  const mine = createMyBuildings({ check: (b, id) => check(b, id), unpack: async () => ({ level: {} }), add: b => { added.push(b); return true; }, storage: { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } },
    store: { put: async (id, b) => { kept.set(id, b); }, get: async id => kept.get(id) }, later: fn => timers.push(fn), slowly: () => null, free: () => false, onFailure: (...a) => failures.push(a),
    host: { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: { state: 'done', name: '燈塔', version } }), take: async p => { taken.push(p); return zip; } } });
  return { mine, kept, added, failures, taken, run: async () => { for (let i = 0; i < 8 && timers.length; i++) await timers.shift()(); } };
};
test('issue 2080: from the host, one not signed is neither kept nor put in the town, and why is said; it is not fetched again and again', async () => {
  const t = town({ zip: storedZip(files()), list: [{ id: ID, state: 'sent', at: 1 }] }); t.mine.watch(); await t.run(); t.mine.watch(); await t.run();
  assert.equal(t.kept.size, 0); assert.equal(t.added.length, 0); assert.equal(t.mine.list[0].state, 'failed'); assert.equal(t.mine.list[0].why, NOT_SIGNED); assert.equal(t.taken.length, 1); assert.equal(t.failures[0][2].stage, 'signature');
});
test('issue 2080: a new version that is not signed takes nothing away: the one kept stays', async () => {
  const old = await signedZip(files(), ours), t = town({ zip: storedZip(files('export default 2;')), kept: new Map([[ID, old]]), list: [{ id: ID, state: 'kept', lot: 3, version: 'v1', redo: true, at: 1 }] }); t.mine.watch(); await t.run();
  assert.equal(t.kept.get(ID), old); assert.equal(t.mine.list[0].state, 'kept'); assert.equal(t.mine.list[0].redo, false); assert.match(t.mine.list[0].why, /原來的還在/);
});
test('issue 2080: one kept from before there were signatures is not run; signed again on the host, it is back on its own lot', async () => {
  const t = town({ zip: await signedZip(files(), ours), kept: new Map([[ID, storedZip(files())]]), list: [{ id: ID, state: 'kept', lot: 3, version: 'v2', at: 1 }] });
  await t.mine.restore(); assert.equal(t.added.length, 0, 'not run'); assert.equal(t.mine.list[0].state, 'sent'); t.mine.watch(); await t.run();
  assert.equal(t.mine.list[0].state, 'kept'); assert.equal(t.mine.list[0].lot, 3); assert.equal(t.added.at(-1).lot, 3); await check(t.kept.get(ID));
});
test('issue 2080: the key is this account\'s alone and never printed; the page has a public key and no private one', () => {
  assert.equal(statSync(ours).mode & 0o777, 0o600); assert.equal(makeKey(ours), false, 'never written over');
  const said = execFileSync('node', ['scripts/building-key.mjs'], { encoding: 'utf8', env: { ...process.env, YOGA2_BUILDING_KEY: ours } }); assert.doesNotMatch(said, /PRIVATE|"d"/);
  chmodSync(ours, 0o644); assert.throws(() => signBytes(bytes('x'), ours), /read by others/); chmodSync(ours, 0o600);
  assert.ok(KEYS.length >= 1, 'a key to check with'); for (const k of KEYS) { assert.deepEqual(Object.keys(k).sort(), ['crv', 'kty', 'x', 'y']); assert.equal(k.crv, 'P-256'); }
  assert.match(readFileSync('src/flow/my-buildings.js', 'utf8'), /check = async \(bytes, id\) => checkSigned\(await readZip\(bytes\), id\)/, 'checked unless a test says otherwise');
});
