import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { backFlaps } from '../helpers/back-top.js';

// Node has no JPEG decoder of its own: jpeg-js (a dev dependency since issue 1753; slow: about 3 s) decodes the texture (the release test does the same
// check in Chrome, which decodes the texture itself).
const jpeg = await import('jpeg-js').then(m => m.default || m, () => null);
test('issue 488: the top is a racerback, no flaps of it on the back\'s sides', { skip: jpeg ? false : 'needs jpeg-js' }, async () => {
  const r = await backFlaps(readFileSync(process.env.BACK_GLB || 'public/models/luna-v2.glb'), d => jpeg.decode(d, { maxMemoryUsageInMB: 1024 }));
  assert.ok(r.points > 200, `too few points measured: ${r.points}`);
  assert.ok(r.topShare < .15, `back sides painted as the top: ${JSON.stringify(r)}`);
});

test('「側面、45度也要好看」: the top\'s hem is level and under the bust\'s fold (front and back within 5 mm, both at 1.073 m or lower)', { skip: jpeg ? false : 'needs jpeg-js' }, async () => {
  const r = await backFlaps(readFileSync(process.env.BACK_GLB || 'public/models/luna-v2.glb'), d => jpeg.decode(d, { maxMemoryUsageInMB: 1024 }));
  assert.ok(r.hemFront && r.hemBack && r.hemFront < 1.073 && r.hemBack < 1.073 && Math.abs(r.hemFront - r.hemBack) < .005, JSON.stringify(r));
});
