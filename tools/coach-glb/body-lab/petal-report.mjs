// Build a self-contained plate. Reference crops come only from the approved redacted sheet.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
assert(dir, 'node petal-report.mjs <Body Lab output>');
const read = name => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const { bust } = read('body.json');
const reference = readFileSync(new URL('petal-reference.jpg', import.meta.url)).toString('base64');
const images = {};
for (const version of ['current', 'before']) {
  const prefix = version === 'before' ? 'before/' : '';
  const hash = read(prefix + 'glb.json').sha256;
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(read(prefix + 'petal.json').sha256, hash, 'Rerun views.cjs with --petal');
  assert.equal(bust[version].sha256, hash, 'Rerun measure.py with --compare');
  const model = { hash, angles: ['右', '左'].map(side => bust[version].sides[side].abdomen_angle.toFixed(3)) };
  for (const [angle, w, h] of [[57, 740, 976], [20, 1116, 1088], [90, 1120, 1600]]) {
    const data = readFileSync(join(dir, prefix + 'petal-' + angle + '.png'));
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16), w);
    assert.equal(data.readUInt32BE(20), h);
    model[angle] = 'data:image/png;base64,' + data.toString('base64');
  }
  images[version] = model;
}
const template = readFileSync(new URL('petal-report.html', import.meta.url), 'utf8');
writeFileSync(join(dir, 'petal.html'), template.replace('REFERENCE_PLATE', reference)
  .replace('MODEL_VIEWS', JSON.stringify(images)));
