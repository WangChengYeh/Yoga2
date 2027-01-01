// Apply the shipped Petal shape to J4 without changing the sports texture.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
function verified(path, sha) {
  const data = readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha);
  return data;
}
const file = verified('public/models/luna-v2.glb', '7b394136313f0ca6d356ad434a863bfd94f04ca2c14d2db8413b1bb539557553');
const rows = JSON.parse(verified('public/coaches/luna-petal.json','af6af5a2586bbeb33b21b0d1d0b5738e242b38a6d509c57ea2ee5e4c4e25819d'));
const size = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20+size));
const body = doc.meshes[0].primitives.find(p => doc.materials[p.material].name === 'Body');
for (const [key, offset] of [['POSITION',1],['NORMAL',4]]) {
  const a = doc.accessors[body.attributes[key]], v = doc.bufferViews[a.bufferView];
  assert.ok(a.type === 'VEC3' && a.componentType === 5126 && !v.byteStride && a.count === 18606);
  const start = size + 28 + (v.byteOffset || 0) + (a.byteOffset || 0);
  for (const row of rows) {
    assert.ok(Number.isInteger(row[0]) && row[0]>=0 && row[0]<a.count);
    for(let c=0;c<3;c++) {
      const value=row[offset+c];
      assert.ok(Number.isFinite(value));
      if(a.min) assert.ok(value>=a.min[c] && value<=a.max[c]);
      file.writeFloatLE(value, start + 12*row[0] + c*4);
    }
  }
}
writeFileSync(process.argv[2],file,{flag:'wx'});
