import test from 'node:test';
import assert from 'node:assert/strict';
import { onContext } from '../src/devices/gpu/index.js';

// Logic round 1: the 3D taken away in the background; the 10 s ran there too, and the app came back to 「3D 畫面已暫停」 for good
// (the browser gives the 3D back only to a page that is seen).
function rig() {
  const on = {}, told = [], timers = new Map(); let id = 0, part;
  const front = { away: false, on: p => { part = p; return () => { part = null; }; } };
  const canvas = { addEventListener: (n, f) => { on[n] = f; }, removeEventListener: n => { delete on[n]; } };
  const off = onContext(canvas, { front, lost: () => told.push('lost'), restored: () => told.push('restored'), gaveUp: () => told.push('gave up'), setTimer: (f, ms) => { assert.equal(ms, 10000); timers.set(++id, f); return id; }, clearTimer: t => timers.delete(t) });
  return { told, timers, on, off, lose: () => on.webglcontextlost({ preventDefault() {} }), give: () => on.webglcontextrestored({}), leave: () => { front.away = true; part.away(); }, back: () => { front.away = false; part.back(); }, wait: () => { const all = [...timers.values()]; timers.clear(); all.forEach(f => f()); }, get part() { return part; } };
}
test('issue 1856: lost in the background: nothing is given up there; back in front it has its 10 s', () => {
  const a = rig(); a.leave(); a.lose(); a.wait(); assert.deepEqual(a.told, ['lost']); a.back(); assert.equal(a.timers.size, 1); a.give(); a.wait(); assert.deepEqual(a.told, ['lost', 'restored']);
  const b = rig(); b.lose(); b.leave(); assert.equal(b.timers.size, 0, 'lost in front, then left'); b.back(); b.wait(); assert.deepEqual(b.told, ['lost', 'gave up']);
});
test('issue 1856: lost in front for 10 s: given up once, as before; going away and back later says nothing more', () => {
  const a = rig(); a.lose(); a.wait(); a.leave(); a.back(); a.wait(); assert.deepEqual(a.told, ['lost', 'gave up']);
  const b = rig(); b.leave(); b.back(); assert.equal(b.timers.size, 0, 'a 3D that is here counts nothing'); b.lose(); b.off(); assert.equal(b.timers.size, 0); assert.equal(b.part, null); assert.deepEqual(Object.keys(b.on), []);
});
