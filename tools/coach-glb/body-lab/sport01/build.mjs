// Apply the shipped Petal shape to J4 without changing the sports texture.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
function verified(path, sha) {
  const data = readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha);
  return data;
}
const file = verified(process.argv[3], '7b394136313f0ca6d356ad434a863bfd94f04ca2c14d2db8413b1bb539557553');
const rows = JSON.parse(verified('public/coaches/luna-petal.json','8e38a2b789968cfe88ea1f2eef182309e6d5ae39e8e89be154f86ca24c5b895c'));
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
const weights = JSON.parse(readFileSync(new URL('./weights.json',import.meta.url)));
const skin = doc.accessors[body.attributes.WEIGHTS_0], view = doc.bufferViews[skin.bufferView];
assert.ok(skin.componentType === 5126 && skin.type === 'VEC4' && !view.byteStride);
const allowed = new Set(rows.map(r=>r[0]));
for(const [i,...influence] of weights) {
  assert.ok(allowed.delete(i) && influence.length===4);
  assert.ok(influence.every(v=>v>=0 && v<=1) && Math.abs(influence.reduce((a,b)=>a+b)-1)<1e-6);
  const start = size+28+(view.byteOffset||0)+(skin.byteOffset||0)+16*i;
  influence.forEach((v,j)=>file.writeFloatLE(v,start+4*j));
}
writeFileSync(process.argv[2],file,{flag:'wx'});
