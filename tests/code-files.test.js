import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCodeFiles, isCodeLoadFailure } from '../src/devices/code/index.js';

// Issue 627 (「去健身房失敗」, iOS 27): a module whose dependency failed once fails again at once for the life of the
// page (measured in the iOS 27 simulator: no new request, not even under a changed address). The owner says why,
// and starts the page again with a note of where to go back to.
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const failed = () => Object.assign(new TypeError('Importing a module script failed.'));

test('issue 627: the server answers, the page will not load the file again → why: remembered', async () => {
  const runtime = [], failures = [];
  const code = createCodeFiles({ fetch: async () => ({ ok: true }), storage: store(), wait: async () => {}, onRuntime: (t, d) => runtime.push([t, d]), onFailure: (m, c, d) => failures.push([m, c, d.stage]) });
  await assert.rejects(code.load('venue:gym', async () => { throw failed(); }), e => e.why === 'remembered');
  assert.deepEqual(failures, [['code', 'LOAD_REMEMBERED', 'venue:gym']]); assert.deepEqual(runtime, [['code-load', { phase: 'remembered', code: 'venue:gym' }]]);
});

test('issue 627: the server does not answer (four tries) → why: server-down', async () => {
  let asked = 0; const code = createCodeFiles({ fetch: async () => { asked++; throw new TypeError('Load failed'); }, storage: store(), wait: async () => {} });
  await assert.rejects(code.load('show:workout', async () => { throw failed(); }), e => e.why === 'server-down');
  assert.equal(asked, 4);
});

test('issue 627: other errors pass through untouched, and a load that works is returned', async () => {
  const code = createCodeFiles({ fetch: async () => { throw new Error('not asked'); }, storage: store(), wait: async () => {} });
  await assert.rejects(code.load('venue:x', async () => { throw new RangeError('build'); }), e => e instanceof RangeError && !e.why);
  assert.equal(await code.load('venue:x', async () => 7), 7);
  assert.equal(isCodeLoadFailure(new TypeError('Importing a module script failed.')), true); assert.equal(isCodeLoadFailure(new Error('x is undefined')), false);
});

test('issue 627: restart keeps where to go back to (once, for a minute), and never twice within two minutes', () => {
  let t = 1000, reloads = 0; const s = store();
  const code = createCodeFiles({ storage: s, reload: () => reloads++, now: () => t });
  assert.equal(code.mayRestart, true); code.restart({ level: 'gym-1' }); assert.equal(reloads, 1);
  const again = createCodeFiles({ storage: s, now: () => t + 5000 });
  assert.equal(again.mayRestart, false, 'a loop of restarts'); assert.deepEqual(again.takeResume().level, 'gym-1'); assert.equal(again.takeResume(), null);
  t += 200000; assert.equal(createCodeFiles({ storage: s, now: () => t }).mayRestart, true);
  createCodeFiles({ storage: s, now: () => t }).restart({ level: 'ring-1' }); assert.equal(createCodeFiles({ storage: s, now: () => t + 70000 }).takeResume(), null, 'an old note');
});

test('issue 627: the levels and the camera load through it; the bundle keeps the real error', () => {
  const venue = readFileSync(new URL('../src/flow/level-venue.js', import.meta.url), 'utf8'), flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(venue, /code\.load\(`venue:\$\{here\.venue\}`/); assert.match(venue, /code\.load\(`show:\$\{here\.show\}`/);
  assert.match(flow, /onFailure\('levels', 'ENTER_FAILED', \{ stage: here\.id, error \}\)/);
  assert.match(flow, /error\?\.why === 'remembered' && code\?\.mayRestart\) \{[^}]*code\.restart\(\{ level: here\.id \}\)/);
  assert.match(app, /if\(module==='camera'&&isCodeLoadFailure\(data\?\.error\)\)cameraCodeFailed\(\)/);
  assert.match(app, /codeFiles\.takeResume\(\)/);
});

test('issue 787: where she stands in the town is kept over an update, once; from the yoga room nothing is', () => {
  const storage = store(), on = {}, page = { document: {}, addEventListener: (e, f) => { on[e] = f; } }; let at = { x: 4.5, z: -7, heading: 1 };
  createCodeFiles({ storage }).keepPlace(() => at, page); on.pagehide();
  const after = createCodeFiles({ storage }); assert.deepEqual(after.takePlace(), at); assert.equal(after.takePlace(), null);
  on.pagehide(); at = null; on.pagehide(); assert.equal(after.takePlace(), null);
  at = { x: 900, z: 0, heading: 0 }; on.pagehide(); assert.equal(after.takePlace(), null, 'not off the map');
});

test('issue 1849: kept anywhere in the town, its far streets and the tower\'s hill too, with the way the street\'s view looks', async () => {
  const { TOWN_EXTENT: town } = await import('../src/coach/roam/hill.js'), storage = store(), on = {}, page = { document: {}, addEventListener: (e, f) => { on[e] = f; } }; let at = null;
  createCodeFiles({ storage }).keepPlace(() => at, page); const after = createCodeFiles({ storage });
  for (const [x, z] of [[24.6, -6.2], [town.x0, town.z0], [town.x1, town.z1]]) { at = { x, z, heading: 0, facing: 1.5, wide: true }; on.pagehide(); assert.deepEqual(after.takePlace(), at); }
  at = { x: 1, z: 1, heading: 0, facing: 1.5, wide: false }; on.pagehide(); assert.deepEqual(after.takePlace(), { x: 1, z: 1, heading: 0, facing: 1.5 });
});

test('issue 1185: the person\'s camera is kept while the page goes, once, as her place is', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const on = {}, page = { document: { visibilityState: 'visible', addEventListener() {} }, addEventListener: (t, f) => { on[t] = f; } };
  let view = { turnDeg: 30, upDeg: -12, zoom: .4 };
  createCodeFiles({ storage }).keepView(() => view, page); on.pagehide();
  const after = createCodeFiles({ storage }); assert.deepEqual(after.takeView(), { turnDeg: 30, upDeg: -12, zoom: .4 }); assert.equal(after.takeView(), null, 'once');
  view = { turnDeg: 0, upDeg: 0, zoom: 0 }; on.pagehide(); assert.equal(after.takeView(), null, 'no zero distance');
});

// Issue 1417 (iPhone, 「當機嗎？」): every file "Load failed" for minutes; the app's listener said it was ready and nothing
// asked it again. Not answering, the page asks the app (yoga2Server); the app looks at itself, starts it again, and the page
// asks once more. The app answering itself and the page still not: WebKit's side, kept apart in the bundle.
test('issue 1417: a server that does not answer is looked at by the app, started again, and asked once more', async () => {
  let up = false, asked = 0; const log = [];
  const files = createCodeFiles({ tries: 2, wait: async () => {}, onRuntime: (type, e) => log.push(`${type}:${e.phase}`),
    fetch: async () => { if (!up) throw new TypeError('Load failed'); return { ok: true }; },
    askApp: async () => { asked++; up = true; return { answers: true, notes: ['ready but not answering', 'restart on 47123', 'answers again'] }; } });
  assert.equal(await files.serverAnswers(), true, 'answers after the app started it again');
  assert.equal(asked, 1); assert.deepEqual(log, ['local-server:answers']);
  const webkit = createCodeFiles({ tries: 2, wait: async () => {}, onRuntime: (type, e) => log.push(`${type}:${e.phase}`),
    fetch: async () => { throw new TypeError('Load failed'); }, askApp: async () => ({ answers: true, notes: [] }) });
  assert.equal(await webkit.serverAnswers(), false); assert.ok(log.includes('code-load:webkit-fails'), 'the app answers itself, the page not: WebKit');
  const web = createCodeFiles({ tries: 2, wait: async () => {}, fetch: async () => { throw new TypeError('Load failed'); }, askApp: () => null });
  assert.equal(await web.serverAnswers(), false, 'no app (the web): as before');
});
