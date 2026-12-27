// The coach's file, taken down, put on and gone back from by the AI that is let in (issue 2477): flow/remote-coach.js over the 換教練 card's own road.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRemoteCoach, PIECE } from '../src/flow/remote-coach.js';
import { createCoachSwitch, createCoachStore, setCoachWearer, AFTER_SHOW } from '../src/coach/model/coach-glb.js';

/** The real store over a data base that is a Map. */
function memory(db = new Map()) {
  const idb = { open() { const r = {}; setTimeout(() => { r.result = { createObjectStore() {}, transaction() { const tx = {}, does = f => { const q = {}; setTimeout(() => { q.result = f(); q.onsuccess?.(); tx.oncomplete?.(); }); return q; }; tx.objectStore = () => ({ get: k => does(() => db.get(k)), put: (v, k) => does(() => { db.set(k, v); }), delete: k => does(() => { db.delete(k); }) }); return tx; } }; r.onsuccess?.(); }); return r; } };
  return { db, ...createCoachStore({ indexedDB: idb }) };
}
const make = () => {
  const store = memory(), worn = [], change = createCoachSwitch({ store, load: async ({ glb }) => { if (new Uint8Array(glb)[0] !== 0x67) throw new Error('這不是 GLB。'); }, wear: () => async () => { worn.push((await store.load())?.name ?? 'Luna'); } });
  return { store, worn, change, coach: createRemoteCoach({ store, change, luna: async () => new Uint8Array([0x67, 1, 2]).buffer, fetchFile: async url => { if (/closed/.test(url)) throw new Error('Failed to fetch'); return new Uint8Array([0x67, 9]).buffer; } }) };
};
const glb = n => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 7) & 255; b[0] = 0x67; return b; }, b64 = b => Buffer.from(b).toString('base64');

test('issue 2477: a file comes in by parts, is checked and put on; it is taken down as it went in, changed, and put on again; the one before comes back', async () => {
  const { coach, store, worn } = make(), file = glb(PIECE * 2 + 500), of = 3; for (let part = 1; part <= of; part++) { const r = await coach.add({ name: 'mine.glb', data: b64(file.subarray((part - 1) * PIECE, part * PIECE)), part, of }); assert.equal(r.ok, true, r.error); }
  assert.deepEqual(worn, ['mine.glb']); assert.deepEqual(Buffer.from((await store.load()).glb), Buffer.from(file));
  let back = [], r = await coach.get(1); assert.equal(r.of, 3); back.push(Buffer.from(r.data, 'base64')); for (let p = 2; p <= r.of; p++) back.push(Buffer.from((await coach.get(p)).data, 'base64')); back = Buffer.concat(back); assert.deepEqual(back, Buffer.from(file)); assert.equal(await coach.get(9), null);
  back[5] = 200; assert.equal((await coach.add({ name: 'second.glb', data: b64(back.subarray(0, PIECE)), part: 1, of: 1 })).ok, true); assert.match((await coach.restore('previous')).text, /mine\.glb/); assert.equal(worn.at(-1), 'mine.glb'); assert.match((await coach.restore('previous')).text, /second\.glb/, 'and forth');
  assert.equal((await coach.restore('luna')).ok, true); assert.equal(worn.at(-1), 'Luna'); assert.match((await coach.restore('previous')).text, /second\.glb/, 'the person\'s own is not lost by it');
});

test('issue 2477: one that is no good changes nothing and says why; from an address too', async () => {
  const { coach, store, worn } = make(); let r = await coach.add({ data: b64(new Uint8Array([1, 2, 3])) }); assert.equal(r.ok, false); assert.match(r.error, /這不是 GLB。.*教練沒有換/); assert.equal(await store.load(), null); assert.deepEqual(worn, []);
  assert.match((await coach.add({ data: '***' })).error, /base64/); assert.match((await coach.add({ data: 'AA==', part: 3, of: 4 })).error, /第 1 份/); assert.match((await coach.add({})).error, /url/); assert.match((await coach.add({ url: 'http://a/b.glb' })).error, /https/); assert.match((await coach.add({ url: 'https://closed/b.glb' })).error, /分段/); assert.match((await coach.restore('previous')).error, /沒有上一個/);
  r = await coach.add({ url: 'https://a.example/b.glb', name: 'b.glb' }); assert.equal(r.ok, true); assert.deepEqual(worn, ['b.glb']); assert.equal((await coach.get()).data, b64(new Uint8Array([0x67, 9])));
});

test('issue 2150: the coach before an AI changed her can come back, Luna too; what the person changed or took away with their own hand is not kept', async () => {
  const { coach, change, store, worn } = make(), add = name => coach.add({ name, data: b64(glb(9)) });
  await add('one.glb'); assert.match((await coach.restore('previous')).text, /Luna/, 'Luna was there before it'); assert.equal(worn.at(-1), 'Luna'); assert.equal(await store.load(), null);
  assert.match((await coach.restore('previous')).text, /one\.glb/, 'and back'); assert.match((await coach.restore('previous')).text, /Luna/);
  await add('two.glb'); await coach.restore('luna'); await coach.restore('luna'); assert.match((await coach.restore('previous')).text, /two\.glb/, 'Luna asked for twice: the one before her is not lost');
  await add('three.glb'); await change.use(glb(9), 'mine.glb'); assert.equal(store.db.size, 1, 'the person chose another'); assert.equal((await coach.restore('previous')).ok, false);
  await add('four.glb'); assert.equal(store.db.size, 2); await change.luna(); assert.equal(store.db.size, 0, '還原預設教練 Luna: nothing of it is left on the phone');
});

test('issue 2150: in a show the AI is answered at once that she is kept and put on after it, not when the show is over', async () => {
  let show = true; setCoachWearer(async () => {}, { free: () => !show }); const store = memory(), change = createCoachSwitch({ store, load: async () => {} }), coach = createRemoteCoach({ store, change });
  const soon = p => Promise.race([p, new Promise(done => setTimeout(done, 200, { ok: false, text: 'still waiting' }))]);
  for (const r of [await soon(coach.add({ name: 'one.glb', data: b64(glb(9)) })), await soon(coach.restore('luna')), await soon(coach.restore('previous'))]) assert.deepEqual([r.ok, r.text], [true, AFTER_SHOW]);
  assert.equal((await store.load()).name, 'one.glb'); show = false; setCoachWearer(null);
});

test('issue 2150: a store app takes no coach from an address (issue 1656), only in parts; the owner\'s own version does', async () => {
  const store = memory(), change = createCoachSwitch({ store, load: async () => {}, wear: () => async () => {} }); let own = false, asked = 0; const coach = createRemoteCoach({ store, change, byAddress: () => own, fetchFile: async () => { asked++; return glb(9).buffer; } });
  const no = await coach.add({ url: 'https://a.example/b.glb' }); assert.equal(no.ok, false); assert.match(no.error, /不從網址下載.*data/); assert.equal(asked, 0, 'nothing is fetched'); assert.equal((await coach.add({ data: b64(glb(9)) })).ok, true);
  own = true; assert.equal((await coach.add({ url: 'https://a.example/b.glb' })).ok, true); assert.equal(asked, 1);
  assert.match(readFileSync('src/flow/remote.js', 'utf8'), /createRemoteCoach\(\{ byAddress: \(\) => !web && Boolean\(cloud\?\.test\)/);
});
test('issue 2654: a store app\'s list says nothing of a test version or an address, and takes none; the owner\'s own version does; the review notes say the coach and the packs can be taken and replaced', async () => {
  const { createRemoteCommands } = await import('../src/flow/remote-commands.js'), { agentGuide } = await import('../src/flow/remote-http.js');
  const make = byAddress => createRemoteCommands({ ready: () => true, coachFile: { byAddress, add: async () => ({ ok: true, text: 'on' }) } }), store = make(false), own = make(true), t = c => c.list().find(x => x.name === 'add_coach_file');
  assert.doesNotMatch(agentGuide({ groups: store.groups() }), /測試版|商店版|https 的檔案網址/); assert.equal('url' in t(store).inputSchema.properties, false); assert.equal((await store.call('add_coach_file', { url: 'https://a.example/b.glb' })).why, 'arguments');
  assert.match(t(own).description, /https 的檔案網址/); assert.equal((await own.call('add_coach_file', { url: 'https://a.example/b.glb' })).ok, true); assert.ok((await own.call('list_commands', { name: 'add_coach_file' })).data.args !== undefined);
  assert.match(readFileSync('docs/STORE_IOS.md', 'utf8'), /take down and replace the coach model and the course packs/); assert.doesNotMatch(readFileSync('docs/STORE_IOS.md', 'utf8'), /reads no files/); assert.match(readFileSync('src/index.html', 'utf8'), /換掉你匯入的教練和課程包/);
});
test('issue 2808: a store\'s app downloads no coach by address, though 雲端 AI is in it: only the native side of a test version says 「test」, and what says nothing is none', async () => {
  const { setupCloudSwitch } = await import('../src/devices/platform/cloud-switch.js'), node = () => ({ addEventListener() {} }), make = async state => { const nodes = {}, c = setupCloudSwitch({ document: { getElementById: id => (nodes[id] ??= node()), body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, ask: async () => state }); await c.look(); return c; };
  const base = { offered: true, way: 'relay', ways: ['relay', 'own'], on: true, paired: true, up: true, ais: [], url: '' }; for (const [state, test] of [[base, false], [{ ...base, test: false }, false], [{ ...base, test: 'yes' }, false], [{ offered: false }, false], [{ ...base, test: true }, true]]) assert.equal((await make(state)).test, test);
  const read = f => readFileSync(f, 'utf8'), swift = read('ios/Yoga2/CloudLink.swift'); assert.match(swift, /#if !NO_LINE\n\s+if takesTestArguments \{ out\["test"\] = true \}[^\n]*\n\s+#endif/); assert.equal(swift.split('out["test"]').length, 2); assert.match(read('ios/package.sh'), /echo ' NO_LINE'/, 'the one for the store is built so');
  assert.match(read('android/app/src/main/java/io/github/wangchengyeh/yoga2/RemoteBridge.java'), /FLAG_DEBUGGABLE\) != 0, relay,/); assert.doesNotMatch(read('android/app/build.gradle'), /debuggable\s*=?\s*true/); for (const f of ['mac/Yoga2', 'windows/Yoga2']) assert.equal(spawnSync('git', ['grep', '-n', '"test"', '--', f]).stdout.toString(), '', `${f}: has no such version`);
});

