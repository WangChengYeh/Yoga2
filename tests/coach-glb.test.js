import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCoachSwitch, loadSavedCoach, renewSavedCoach, setupCoachPanel } from '../src/coach/model/coach-glb.js';
import { COACHES } from '../src/coach/model/coaches.js';

function fakeDocument() {
  const els = {};
  const el = id => els[id] ||= { id, value: '', hidden: false, textContent: '', files: null, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } };
  for (const id of ['coach-glb', 'coach-reset', 'coach-glb-status']) el(id);
  return { els, getElementById: id => els[id] || null };
}
const memoryStore = () => { let saved = null; return { saved: () => saved, load: async () => saved, save: async (glb, name) => { saved = { glb, name }; }, remove: async () => { saved = null; } }; };

test('a chosen coach GLB is checked first, kept only if it passes, then used on the next visit', async () => {
  const doc = fakeDocument(), store = memoryStore(); let reloads = 0;
  const load = async ({ glb }) => { assert.ok(glb instanceof ArrayBuffer, 'the picked file is read once, then bytes'); if (new TextDecoder().decode(glb) === 'bad') throw new Error('骨架不相容'); return { model: true }; };
  setupCoachPanel({ document: doc, store, load, reload: () => reloads++ });
  assert.match(doc.els['coach-glb-status'].textContent, /Luna/); assert.equal(doc.els['coach-reset'].hidden, true);
  doc.els['coach-glb'].files = [new File(['bad'], 'bad.glb')]; await doc.els['coach-glb'].listeners.change();
  assert.match(doc.els['coach-glb-status'].textContent, /不能用這個檔案：骨架不相容/); assert.equal(store.saved(), null); assert.equal(reloads, 0);
  doc.els['coach-glb'].files = [new File(['ok'], 'mine.glb')]; await doc.els['coach-glb'].listeners.change();
  assert.equal(store.saved().name, 'mine.glb'); assert.equal(reloads, 1);
  const saved = await loadSavedCoach({ store, load: async p => ({ from: p.name }) });
  assert.deepEqual({ ...saved, glb: undefined }, { model: { from: 'mine.glb' }, name: 'mine.glb', glb: undefined });
  assert.equal(saved.glb, store.saved().glb, 'the saved GLB, for her pictures after a lost context (issue 652)');
  const again = fakeDocument(); setupCoachPanel({ document: again, store, load, reload: () => reloads++, current: 'mine.glb' });
  assert.equal(again.els['coach-reset'].hidden, false);
  await again.els['coach-reset'].listeners.click(); assert.equal(store.saved(), null); assert.equal(reloads, 2);
  assert.equal(await loadSavedCoach({ store }), null);
});

test('issue 1100: 「照片跟model 完全不行」: a coach in memory is its bytes: changing coach makes no Blob that an iPhone could fail to read', async () => {
  const { createCoachSwitch, createCoachStore } = await import('../src/coach/model/coach-glb.js');
  const { validateGLBProfile } = await import('../src/coach/model/glb-file.js'); const { glbBytes } = await import('../src/coach/model/coach-store.js');
  const saved = []; const store = { save: async (glb, name) => saved.push([glb, name]) }; let reloads = 0;
  const RealBlob = globalThis.Blob; let made = 0; globalThis.Blob = class extends RealBlob { constructor(...a) { super(...a); made++; } };
  try {
    const bytes = new Uint8Array([1, 2, 3, 4]).subarray(1), seen = [];
    await createCoachSwitch({ store, load: async p => seen.push(p.glb), reload: () => reloads++ }).use(bytes, '阿中');
    assert.equal(made, 0, 'no Blob made in memory'); assert.ok(saved[0][0] instanceof ArrayBuffer); assert.deepEqual([...new Uint8Array(saved[0][0])], [2, 3, 4]); assert.equal(saved[0][1], '阿中'); assert.equal(reloads, 1);
    assert.ok(seen[0] instanceof ArrayBuffer, 'checked as bytes too');
  } finally { globalThis.Blob = RealBlob; }
  assert.equal(validateGLBProfile({ schema: 3, glb: new ArrayBuffer(64) }).glb.byteLength, 64);
  assert.equal((await glbBytes(new RealBlob(['abcd']))).byteLength, 4);
  // kept as bytes, given back as bytes (no Blob around them)
  const db = new Map(), idb = { open() { const r = {}; setTimeout(() => { r.result = { createObjectStore() {}, transaction() { const tx = {}; tx.objectStore = () => ({ get: k => { const q = {}; setTimeout(() => { q.result = db.get(k); q.onsuccess?.(); tx.oncomplete?.(); }); return q; }, put: (v, k) => { const q = {}; setTimeout(() => { db.set(k, v); q.onsuccess?.(); tx.oncomplete?.(); }); return q; } }); return tx; } }; r.onsuccess?.(); }); return r; } };
  const kept = createCoachStore({ indexedDB: idb }); await kept.save(new Uint8Array([9, 8, 7]), 'x'); const back = await kept.load();
  assert.ok(back.glb instanceof ArrayBuffer); assert.deepEqual([...new Uint8Array(back.glb)], [9, 8, 7]);
});

test('issue 2236: one of the app\'s own coaches kept from before its file was made anew is taken again after the start, for the next visit; the person\'s own file never, nor one changed or cut meanwhile', async () => {
  const c = COACHES.find(o => o.id === 'man'), run = async (kept, { gives = new ArrayBuffer(c.bytes), during = async () => {} } = {}) => {
    let saved = kept, got = 0; const store = { load: async () => saved, save: async (glb, name) => { saved = { glb, name }; } };
    const id = await renewSavedCoach({ store, get: async one => { got++; assert.equal(one.id, 'man'); await during(store); return gives; } }); return { id, got, saved };
  }, old = { glb: new ArrayBuffer(c.bytes - 9), name: '男教練' };
  const done = await run(old); assert.equal(done.id, 'man'); assert.equal(done.saved.name, '阿中'); assert.equal(done.saved.glb.byteLength, c.bytes);
  for (const kept of [null, { glb: new ArrayBuffer(c.bytes), name: '阿中' }, { glb: new ArrayBuffer(5), name: 'mine.glb' }, { glb: new ArrayBuffer(5), name: '阿中・我的造型' }]) { const r = await run(kept); assert.equal(r.id, null); assert.equal(r.got, 0, kept?.name); assert.equal(r.saved, kept); }
  assert.equal((await run(old, { gives: new ArrayBuffer(7) })).saved, old, 'cut short: the one that works stays');
  const changed = await run(old, { during: store => createCoachSwitch({ store, load: async () => {}, reload() {}, wear: () => null }).use(new ArrayBuffer(3), 'mine.glb') }); assert.equal(changed.saved.name, 'mine.glb');
  assert.match(readFileSync('src/app.js', 'utf8'), /if \(coachName\) void renewSavedCoach\(\)/);
});
test('issue 1107: 「換GLB 不需要退出，可能要久一點」: with a wearer the coach is changed where she is, the page is not started again', async () => {
  const { createCoachSwitch } = await import('../src/coach/model/coach-glb.js'); const saved = [], worn = [], reloads = [];
  const store = { save: async (b, n) => saved.push(n), remove: async () => saved.push(null) };
  const change = createCoachSwitch({ store, load: async () => ({}), reload: () => reloads.push(1), wear: () => async () => worn.push(saved.at(-1)) });
  assert.equal(await change.use(new Uint8Array([1]), '阿中', { checked: true }), true); assert.equal(await change.luna(), true);
  assert.deepEqual(worn, ['阿中', null]); assert.equal(reloads.length, 0);
  const old = createCoachSwitch({ store, load: async () => ({}), reload: () => reloads.push(1), wear: () => null });
  assert.equal(await old.luna(), false); assert.equal(reloads.length, 1, 'without one (a check of its own) the page starts again');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /await wearCoach\(\); setCoachWearer\(wearCoach, \{ free: \(\) => !levels\?\.drivesCoach\(\) && !\['enter', 'show'\]\.includes\(levels\?\.state\.phase\), luna: \(\) => net\.get\(coachModelUrl, /, 'the start and every change put her on the stage the same way');
  assert.match(app, /const old = coachModel; if \(old\) \{[^\n]*disposeAvatar\(old\)/, 'the one there goes first: a phone holds one coach');
});

test('issue 1656: a store app does not put on, and forgets, a coach the host made (我的造型); the web page and an imported GLB are kept', async () => {
  const { loadSavedCoach } = await import('../src/coach/model/coach-glb.js');
  const { MINE } = await import('../src/coach/model/coaches.js');
  const store = name => { const s = { kept: { glb: new Blob(['x']), name }, removed: false, load: async () => s.kept, remove: async () => { s.removed = true; s.kept = null; } }; return s; };
  const load = async () => ({ fake: true });
  const host = store(`Luna${MINE}`);
  assert.equal(await loadSavedCoach({ store: host, load, hostMade: true }), null);
  assert.equal(host.removed, true);
  const web = store(`Luna${MINE}`);
  assert.ok(await loadSavedCoach({ store: web, load, hostMade: false }), 'the web page keeps its outfit');
  const own = store('my-coach.glb');
  assert.ok(await loadSavedCoach({ store: own, load, hostMade: true }), 'a GLB imported from the device stays in the app');
  assert.equal(own.removed, false);
});

test('issue 1874: a coach changed while a show plays is kept, and put on when the show is over; a show that begins waits for one being put on', async () => {
  const { createCoachSwitch, setCoachWearer, coachReady, AFTER_SHOW } = await import('../src/coach/model/coach-glb.js'); let show = true, there = null, let_ = null; const saved = [], worn = [], told = [];
  const store = { save: async (b, n) => saved.push(n), remove: async () => saved.push(null) }, tick = ms => new Promise(r => setTimeout(r, ms));
  setCoachWearer(async () => { await new Promise(r => { let_ = r; }); worn.push(there = saved.at(-1)); }, { free: () => !show });
  try {
    const change = createCoachSwitch({ store, load: async () => ({}) }), done = [change.use(new Uint8Array([1]), '阿橘', { checked: true, waits: t => told.push(t) }), change.use(new Uint8Array([1]), '阿中', { checked: true })];
    await tick(300); assert.deepEqual([saved, worn, told, let_], [['阿橘', '阿中'], [], [AFTER_SHOW], null], 'kept, and not touched while the show has her'); assert.match(AFTER_SHOW, /表演結束就換上/); assert.equal(coachReady(), null, 'the show does not wait for what waits for it');
    show = false; await tick(300); assert.ok(let_, 'the show is over: she comes'); const ready = coachReady(); assert.ok(ready);
    const luna = change.luna(); let here = false; ready.then(() => { here = true; }); await tick(20); assert.equal(here, false); let_(); await ready; assert.equal(there, null, 'as it was kept last'); assert.deepEqual(await Promise.all(done), [true, true]); assert.equal(worn.length, 1, 'once for the two');
    await tick(20); let_(); assert.equal(await luna, true); assert.equal(worn.length, 2, 'one after the other'); assert.equal(coachReady(), null);
  } finally { setCoachWearer(null); }
});

// Found by a tracer: 還原 with no network and Luna not kept here: 阿橘 was taken off first, and nobody stood on the mat.
test('issue 1107: back to Luna without a network: her file is asked for first; it does not come, and the coach stays, on the stage and in the store', async () => {
  const { createCoachSwitch, setCoachWearer, setupCoachPanel } = await import('../src/coach/model/coach-glb.js'); let kept = '阿橘', stage = '阿橘', gives = async () => { throw new Error('Model HTTP 503'); }; const log = [];
  const store = { save: async (b, n) => { kept = n; }, remove: async () => { log.push('removed'); kept = null; } };
  setCoachWearer(async ({ luna }) => { log.push(luna); stage = kept ?? 'Luna'; }, { luna: () => { log.push('asked'); return gives(); } });
  try {
    const change = createCoachSwitch({ store, load: async () => ({}) }); await assert.rejects(change.luna(), /Luna 沒有下載完，教練先不換/); assert.deepEqual([kept, stage, log], ['阿橘', '阿橘', ['asked']]);
    const els = {}, document = { getElementById: id => (els[id] ||= { id, textContent: '', on: {}, addEventListener(t, f) { this.on[t] = f; } }) };
    setupCoachPanel({ document, store, load: async () => ({}), current: () => (stage === 'Luna' ? null : stage) }); await els['coach-reset'].on.click(); assert.match(els['coach-glb-status'].textContent, /^還原失敗：Luna 沒有下載完/); assert.equal(els['coach-reset'].hidden, false, 'to press once more');
    log.length = 0; gives = async () => 'her bytes'; await els['coach-reset'].on.click(); assert.deepEqual([kept, stage, log], [null, 'Luna', ['asked', 'removed', 'her bytes']], 'the file she is made of is that one, not asked for again');
    // Another coach chosen while Luna's file is on its way: the last one asked for it is.
    let come; gives = () => new Promise(r => { come = r; }); const luna = change.luna(); await change.use(new Uint8Array([1]), '阿中', { checked: true }); come('late'); await luna; assert.deepEqual([kept, stage], ['阿中', '阿中']);
  } finally { setCoachWearer(null); }
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /luna \? \{ download: async \(\) => luna \} : \{\}/);
});
