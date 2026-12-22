// Issue 1534 「嘴」: dark strokes on Luna's jaw, seen from below on an iPhone. Head and Body meet under the jaw and their
// edges overlap there; drawn from both sides, the back of the overlapping edge showed as thin dark lines. Her skin is
// drawn from the front side only (tools/coach-glb/one_sided.py); the GLB in the app is checked, not the tool's text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1534: Luna\'s skin (Head, Body) is drawn from the front side only; the rest as it was', () => {
  const b = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url)), n = b.readUInt32LE(12);
  const materials = JSON.parse(b.subarray(20, 20 + n).toString()).materials, side = Object.fromEntries(materials.map(m => [m.name, Boolean(m.doubleSided)]));
  assert.equal(side.Head, false); assert.equal(side.Body, false);
  for (const thin of ['Lashes', 'LashesBrows', 'TeethPhoto', 'LipPhoto']) assert.equal(side[thin], true, `${thin}: a thin sheet, seen from both sides`);
});
