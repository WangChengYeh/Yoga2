// Package the fixed target, both real GLB renders and their projection masks.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
assert(dir, 'node curve-report.mjs <folder with before.glb, current.glb and target.png>');
const read = name => readFileSync(join(dir, name));
const json = name => JSON.parse(read(name));
const sha = data => createHash('sha256').update(data).digest('hex');
const { bust } = json('body.json');
function png(data, width, height) {
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  if (width) assert(w === width && h === height, 'Unexpected GLB view dimensions');
  else assert(Math.abs(w / h - 2.1) < .02, 'Expected 90 / 135 / 180 degree AI sheet');
  return 'data:image/png;base64,' + data.toString('base64');
}
const pair = ['before', 'current'].map(version => {
  const prefix = version === 'before' ? 'before/' : '';
  const hash = sha(read(version + '.glb'));
  for (const name of ['glb', 'curve']) {
    assert.equal(json(prefix + name + '.json').sha256, hash, 'Rerun views.cjs with --curve');
  }
  assert.equal(bust[version].sha256, hash, 'Rerun measure.py with --compare');
  const angles = ['右', '左'].map(side => bust[version].sides[side].abdomen_angle.toFixed(3));
  return { hash, angles, prefix };
});
const target = read('target.png');
const study = [{ hash: sha(target), curve: png(target) }];
for (const { hash, angles, prefix } of pair) {
  const item = { hash, angles };
  for (const suffix of ['', '-mask', '-arc', '-arc-mask']) {
    const key = 'curve' + suffix;
    item[key] = png(read(prefix + key + '.png'), 1680, 800);
  }
  for (const pose of ['wear', 'reach', 'open']) {
    const standing = pose === 'wear';
    for (const angle of standing ? [0, 90, 135, 180] : [0, 135, 180]) {
      const key = pose + '-' + angle;
      item[key] = png(read(prefix + 'curve-' + key + '.png'), standing ? 1040 : 1300, standing ? 1600 : 1080);
    }
  }
  study.push(item);
}
const template = readFileSync(new URL('curve-report.html', import.meta.url), 'utf8');
writeFileSync(join(dir, 'curve.html'), template.replace('CURVE_DATA', JSON.stringify(study)));
