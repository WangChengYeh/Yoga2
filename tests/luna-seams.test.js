// Issue 1534: thin grey zigzag lines under both of Luna's eyes and at the tails of her brows, on an iPhone. The two texels
// along each island's edge of her skin's pictures were darker than the skin behind them; where two islands meet on her face,
// filtering drew them as a line. tools/coach-glb/seam_paint.py repaints them, and it must run after every step that repaints
// the skin, or the dark rim comes back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test("issue 1534: Luna's skin seams are repainted last, and the GLB in the app is that build", () => {
  const src = JSON.parse(readFileSync(new URL('../public/models/luna-source.json', import.meta.url), 'utf8'));
  const steps = src.build.split('&&').map(s => s.trim());
  assert.match(steps.at(-1), /^python tools\/coach-glb\/seam_paint\.py luna\.glb luna\.glb$/, 'seam_paint.py is the last step');
  assert.ok(src.modifications.some(m => /issue 1534/.test(m) && /seam_paint\.py/.test(m)), 'the modification is recorded');
  const glb = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url));
  assert.equal(glb.length, src.output_bytes); assert.equal(createHash('sha256').update(glb).digest('hex'), src.output_sha256);
  const tool = readFileSync(new URL('../tools/coach-glb/seam_paint.py', import.meta.url), 'utf8');
  assert.match(tool, /RIM=2, PAD=12/, 'two texels of rim, twelve outside');
});
