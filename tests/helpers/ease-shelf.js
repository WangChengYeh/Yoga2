// What src/coach/lesson/skin-ease.js works out for a coach (a third of a second), kept between the test processes: about eighty files stand the same
// Luna up, and on GitHub's machine that pushed them over their time. The name is made from all that goes into it (her points, weights, bones at
// rest and the program itself), so nothing old is ever found. tests/skin-ease.test.js works it out anew and compares.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Float32BufferAttribute } from 'three';

const program = ['skin-ease.js', 'rig.js'].map((f) => readFileSync(new URL(`../../src/coach/lesson/${f}`, import.meta.url)));
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
function place(mesh, legs) {
  const h = createHash('sha256'), { position, skinIndex, skinWeight } = mesh.geometry.attributes; for (const p of program) h.update(p);
  for (const a of [position, skinIndex, skinWeight, mesh.geometry.index]) h.update(bytes(a.array));
  for (const b of mesh.skeleton.bones) h.update(bytes(Float64Array.from(b.matrixWorld.elements))); for (const m of mesh.skeleton.boneInverses) h.update(bytes(Float64Array.from(m.elements)));
  h.update(legs.map((l) => `${l.upLeg.name}${l.sign}`).join()); return join(tmpdir(), `yoga2-ease-${h.digest('hex').slice(0, 24)}.bin`);
}
export const easeShelf = () => ({
  get(mesh, legs) {
    const file = place(mesh, legs), size = mesh.geometry.attributes.position.count * 3; if (!existsSync(file)) return null;
    const raw = readFileSync(file), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), n = all.length / size; if (!Number.isInteger(n) || n < 2 || n % 2) return null;
    const one = (i) => new Float32BufferAttribute(all.slice(i * size, (i + 1) * size), 3), half = Array.from({ length: n / 2 }, (_, i) => i); return { targets: half.map(one), leans: half.map((i) => one(i + n / 2)) };
  },
  put(mesh, legs, { targets, leans }) { const file = place(mesh, legs), own = `${file}.${randomUUID()}`; writeFileSync(own, Buffer.concat([...targets, ...leans].map((a) => bytes(a.array)))); renameSync(own, file); }, // whole or not at all: others are reading
});
