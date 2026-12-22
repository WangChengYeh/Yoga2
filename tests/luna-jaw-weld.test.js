// Issue 1534: black specks along Luna's jaw in a close-up of her face on a phone. Her Head and Body meet in a ring under
// her jaw, each with its own copy of the ring's vertices; they were up to 0.22 mm apart, and with her skin drawn from the
// front side only the cracks showed what was behind them. tools/coach-glb/weld_seam.py makes each Body vertex of the ring
// its Head partner exactly. The GLB in the app is checked: no Body vertex is near a Head vertex without being on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function positions(b, j, bin, name) {
  const prim = j.meshes[0].primitives.find(p => j.materials[p.material].name === name), a = j.accessors[prim.attributes.POSITION], v = j.bufferViews[a.bufferView];
  assert.equal(a.componentType, 5126); assert.ok(!v.byteStride || v.byteStride === 12);
  return new Float32Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * 12));
}

test("issue 1534: the ring under Luna's jaw is one edge: each Body vertex there is on a Head vertex, none a hair off", () => {
  const b = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString());
  const bin = b.subarray(28 + n), H = positions(b, j, bin, 'Head'), B = positions(b, j, bin, 'Body');
  const band = P => { const out = []; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > 1.39 && P[i + 1] < 1.41) out.push([P[i], P[i + 1], P[i + 2]]); return out; };
  const head = band(H); let on = 0, near = 0;
  for (const p of band(B)) {
    let best = Infinity; for (const q of head) best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    if (best === 0) on++; else if (best < .0005) near++;
  }
  assert.ok(on >= 200, `the ring is welded (${on} Body vertices on Head ones)`); assert.equal(near, 0, 'no Body vertex within half a millimetre of a Head one but not on it');
  const src = JSON.parse(readFileSync(new URL('../public/models/luna-source.json', import.meta.url), 'utf8'));
  assert.match(src.build, /&& python tools\/coach-glb\/weld_seam\.py luna\.glb luna\.glb/);
});
