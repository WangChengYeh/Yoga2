import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visionGap, SHOW_GAP } from '../src/coach/watch/pose-panel.js';

// Agent 2 on the OnePlus (2026-12-22): in level 2's show one pose detection a second (~0.5 s each) stopped the picture ~0.2 s.
test('issue 1806: in a level show the camera reads at most once every SHOW_GAP; a lesson keeps its rate', () => {
  assert.equal(visionGap({ fps: 15 }), 1000 / 15);
  assert.equal(visionGap({ fps: 15, show: true }), SHOW_GAP);
  assert.equal(visionGap({ fps: 15, powerSaving: true }), 350);
  assert.equal(visionGap({ fps: .25, show: true }), 4000, 'a slower setting stays slower');
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /inShow:\(\)=>Boolean\(levels\?\.drivesCoach\(\)\|\|/);
});
