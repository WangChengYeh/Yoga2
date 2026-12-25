import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadCharacter } from './helpers/character.js';
import { faceNormalRoughness } from './helpers/face-light.js';

test('issue 2421: creases on the separate mouth and chin fail face-light', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'face-light-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = readFileSync('public/models/luna-v2.glb'), length = bytes.readUInt32LE(12);
  const glb = JSON.parse(bytes.subarray(20, 20 + length));
  const jaw = glb.meshes[0].primitives[15];
  assert.equal(glb.materials[jaw.material].name, 'Head');
  const normal = glb.accessors[jaw.attributes.NORMAL], view = glb.bufferViews[normal.bufferView];
  const start = 28 + length + (view.byteOffset || 0) + (normal.byteOffset || 0);
  for (let i = 0; i < normal.count; i += 2) {
    const at = start + i * (view.byteStride || 12);
    for (let k = at; k < at + 12; k += 4) bytes.writeFloatLE(-bytes.readFloatLE(k), k);
  }
  const path = join(dir, 'creased-chin.glb');
  writeFileSync(path, bytes);
  const roughness = faceNormalRoughness(await loadCharacter(path));
  assert.ok(roughness >= 3, `creased chin measured only ${roughness}°`);
});
