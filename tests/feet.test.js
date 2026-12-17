import test from 'node:test';
import assert from 'node:assert/strict';
import { offMat, MAT, HILL_SPOT } from '../src/coach/roam/hill.js';

test('she stands on the street, not a mat\'s height over it; on the mat and on the hill as before', () => {
  assert.ok(Math.abs(offMat(0, 0)) < 1e-9 && Math.abs(offMat(.3, -.8)) < 1e-9);
  assert.equal(offMat(-5.2, -9.6), -MAT.over); assert.equal(offMat(0, -4), -MAT.over);
  const edge = offMat(MAT.x + .12, 0); assert.ok(edge < 0 && edge > -MAT.over, 'a step down, not a jump');
  assert.ok(Math.abs(offMat(HILL_SPOT.x, HILL_SPOT.z)) < 1e-9);
});
