// Offline comparison of the selected AI sheet with the actual Luna GLB.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [dir, target] = process.argv.slice(2);
assert(dir && target, 'node suit-report.mjs <Body Lab output> <AI turnaround.png>');
const read = file => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const { sha256 } = read('glb.json');
assert.equal(read('suit.json').sha256, sha256, 'Rerun views.cjs with --suit for this GLB');
const model = read('body.json').bust.current;
assert.equal(model.sha256, sha256, 'Rerun measure.py for this GLB');
const template = readFileSync(new URL('suit-report.html', import.meta.url), 'utf8');
function png(file, ratio) {
  const data = readFileSync(file);
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Expected a PNG image');
  assert(Math.abs(data.readUInt32BE(16) / data.readUInt32BE(20) - ratio) < .02, 'Unexpected image aspect ratio');
  return 'data:image/png;base64,' + data.toString('base64');
}
const html = template.replace('AI_SHEET', png(target, 2.1))
  .replace('GLB_SHEET', png(join(dir, 'suit.png'), 2.1))
  .replace('GLB_MASK', png(join(dir, 'suit-mask.png'), .7))
  .replace('GLB_HASH', sha256.slice(0, 12))
  .replace('ANGLES', ['右', '左'].map(k => k + ' ' + model.sides[k].abdomen_angle.toFixed(2) + '°').join('、'));
writeFileSync(join(dir, 'suit.html'), html);
