// The coach's file, taken down, put on and gone back from by the AI that is let in (issue 2477): flow/remote-coach.js over the 換教練 card's own road.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteCoach, PIECE } from '../src/flow/remote-coach.js';
import { createCoachSwitch } from '../src/coach/model/coach-glb.js';

/** As coach-store.js keeps them, without a data base. */
function memory() { let now = null, was = null; return { load: async () => now, save: async (glb, name) => { if (now) was = now; now = { glb, name }; }, remove: async () => { if (now) was = now; now = null; }, back: async () => { if (!was) return null; [now, was] = [was, now]; return now.name; } }; }
const make = () => {
  const store = memory(), worn = [], change = createCoachSwitch({ store, load: async ({ glb }) => { if (new Uint8Array(glb)[0] !== 0x67) throw new Error('這不是 GLB。'); }, wear: () => async () => { worn.push((await store.load())?.name ?? 'Luna'); } });
  return { store, worn, coach: createRemoteCoach({ store, change, luna: async () => new Uint8Array([0x67, 1, 2]).buffer, fetchFile: async url => { if (/closed/.test(url)) throw new Error('Failed to fetch'); return new Uint8Array([0x67, 9]).buffer; } }) };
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
