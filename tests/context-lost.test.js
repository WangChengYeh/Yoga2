import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onContext } from '../src/devices/gpu/index.js';
import { createLoadingScreen } from '../src/devices/display/loading-screen.js';
import { createPause } from '../src/flow/pause.js';

// Logic round 1: the 3D taken away in the background; the 10 s ran there too, and the app came back to a card that asked for a reload, for good
// (the browser gives the 3D back only to a page that is seen).
function rig() {
  const on = {}, told = [], timers = new Map(); let id = 0, part;
  const front = { away: false, on: p => { part = p; return () => { part = null; }; } };
  const canvas = { addEventListener: (n, f) => { on[n] = f; }, removeEventListener: n => { delete on[n]; } };
  const off = onContext(canvas, { front, lost: () => told.push('lost'), restored: () => told.push('restored'), late: () => told.push('late'), setTimer: (f, ms) => { assert.equal(ms, 45000); timers.set(++id, f); return id; }, clearTimer: t => timers.delete(t) });
  return { told, timers, on, off, lose: () => on.webglcontextlost({ preventDefault() {} }), give: () => on.webglcontextrestored({}), leave: () => { front.away = true; part.away(); }, back: () => { front.away = false; part.back(); }, wait: () => { const all = [...timers.values()]; timers.clear(); all.forEach(f => f()); }, get part() { return part; } };
}
test('issue 1856: lost in the background: nothing is given up there; back in front it has its 45 s', () => {
  const a = rig(); a.leave(); a.lose(); a.wait(); assert.deepEqual(a.told, ['lost']); a.back(); assert.equal(a.timers.size, 1); a.give(); a.wait(); assert.deepEqual(a.told, ['lost', 'restored']);
  const b = rig(); b.lose(); b.leave(); assert.equal(b.timers.size, 0, 'lost in front, then left'); b.back(); b.wait(); assert.deepEqual(b.told, ['lost', 'late']);
});
test('issue 1856: lost in front for 45 s: said once; going away and back later says nothing more', () => {
  const a = rig(); a.lose(); a.wait(); a.leave(); a.back(); a.wait(); assert.deepEqual(a.told, ['lost', 'late']);
  const b = rig(); b.leave(); b.back(); assert.equal(b.timers.size, 0, 'a 3D that is here counts nothing'); b.lose(); b.off(); assert.equal(b.timers.size, 0); assert.equal(b.part, null); assert.deepEqual(Object.keys(b.on), []);
});

// Report 2999 (an iPhone, 0.21.3): the 3D was given up, and 19 s later the phone gave it back. The app had shut everything (the lesson's buttons off, the
// tasks blocked) and stayed behind 「請重新載入」, the 3D there under it: what a person calls a crash (issue 2940).
test('issue 2940: the 3D comes back after the 45 s: the card goes, she goes on, nothing asks for a reload any more', () => {
  const make = () => ({ textContent: '', hidden: false, addEventListener() {} }), els = { loading: { ...make(), hidden: true }, 'loading-title': make(), 'loading-detail': make(), retry: { ...make(), hidden: true }, '.spinner': make() };
  const card = createLoadingScreen({ document: { getElementById: id => els[id], querySelector: q => els[q] }, reload() {} }), pause = createPause(), did = []; pause.register('lesson', { pause: () => did.push('stands'), resume: () => did.push('goes on') });
  const on = {}; let due = null;
  onContext({ addEventListener: (n, f) => { on[n] = f; }, removeEventListener() {} }, { setTimer: f => { due = f; return 1; }, clearTimer: () => { due = null; },
    lost: () => { pause.hold('3d'); card.away('恢復中', ''); }, late: () => card.late('還沒回來', ''), restored: () => { pause.release('3d'); card.back(); } });
  const lose = () => on.webglcontextlost({ preventDefault() {} }), says = () => (els.loading.hidden ? 'gone' : els['loading-title'].textContent) + (els.retry.hidden ? '' : ' + reload');
  lose(); assert.equal(says(), '恢復中'); due(); assert.equal(says(), '還沒回來 + reload'); assert.equal(els['.spinner'].hidden, false, 'still waited for'); assert.deepEqual(did, ['stands']);
  on.webglcontextrestored({}); assert.equal(says(), 'gone'); assert.deepEqual(did, ['stands', 'goes on']); assert.equal(els.retry.hidden, true);
  lose(); due(); lose(); assert.equal(says(), '恢復中', 'taken once more: waited for anew'); on.webglcontextrestored({}); assert.equal(says(), 'gone');
});
test('issue 2940: the app itself: a late 3D shuts nothing for good; the phone\'s AI makes room and is on again with the picture', async () => {
  const app = await readFile('src/app.js', 'utf8'), late = app.match(/\n {4}late: \(\) => \{(.*)\},\n/)[1];
  assert.match(late, /loadingScreen\.late\(/); assert.doesNotMatch(late, /showError|state\.|posePanel|scheduler/); assert.match(late, /aiMadeRoom = true; voicePanel\.stopAI\(/); assert.match(app, /pause\.release\('3d'\);loadingScreen\.back\(\);.*if\(aiMadeRoom\)\{aiMadeRoom=false;voicePanel\?\.startAI\(\);\}/);
});
