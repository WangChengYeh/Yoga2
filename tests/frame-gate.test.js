import test from 'node:test';
import assert from 'node:assert/strict';
import { frameGate } from '../src/devices/gpu/pacing.js';

// The browser's frame calls: `hz` a second, a little uneven, with times rounded to 1 ms as WebKit gives them (issue 1255).
const calls = (hz, seconds, seed = 7) => { let x = seed, t = 0; const out = []; const r = () => (x = (x * 16807) % 2147483647) / 2147483647; while (t < seconds * 1000) { t += 1000 / hz + (r() - .5) * 1.2; out.push(Math.round(t)); } return out; };
const run = (due, hz, fps) => { const drawn = calls(hz, 10).filter(t => due(t, fps)); const gaps = drawn.slice(1).map((t, i) => t - drawn[i]); return { rate: drawn.length / 10, worst: Math.max(...gaps) }; };
test('the frame gate draws the frame rate asked for, evenly, whatever the screen refresh (as before it moved here)', () => {
  for (const [hz, fps] of [[30, 30], [60, 30], [120, 30], [60, 60], [120, 60], [60, 15], [60, 20]]) {
    const g = frameGate(), r = run((t, f) => g.due(t, f), hz, fps);
    assert.ok(Math.abs(r.rate - Math.min(fps, hz)) <= Math.max(1.5, fps * .08), `${hz} Hz, ${fps} FPS: ${r.rate}/s`);
    assert.ok(r.worst < 1000 / Math.min(fps, hz) + 1000 / hz + 2, `${hz} Hz, ${fps} FPS: no long gap (${r.worst} ms)`);
  }
});

test('the gate keeps a record for the debug bundle: draws, turned-away calls, gaps', () => {
  const g = frameGate(); for (const t of calls(60, 3)) g.due(t, 30);
  const f = g.frames; assert.ok(f.drawn > 80 && f.skipped > 80, JSON.stringify(f)); assert.ok(f.gapsMs['<40'] > 80); assert.ok(f.perSecond.length >= 2 && f.perSecond.every(n => n >= 28 && n <= 32), JSON.stringify(f.perSecond));
  g.due(10000, 30); assert.equal(g.frames.gapsMs['>=250'], 1, 'a stall shows'); assert.ok(g.frames.worstGapMs > 6000); assert.deepEqual(g.frames.long.at(-1)[0], 10000, 'with its time, to set beside the timeline');
});
