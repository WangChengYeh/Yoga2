// Quantify the specks on the compiled JPEG, using the game's own dye weights.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { paintTexel } from '../../../src/show-kit/twin.js';

const sampler = fileURLToPath(new URL('./sample_collar.py', import.meta.url));
function channel(byte) {
  const v = byte / 255;
  return (v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) ** (1 / 2.2);
}
function spots(file) {
  const rgb = execFileSync('python3', [sampler, file]);
  assert.equal(rgb.length, 17826 * 3, 'expected the #2218 collar sample');
  let tinted = 0, strong = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const { top } = paintTexel(channel(rgb[i]), channel(rgb[i + 1]), channel(rgb[i + 2]), [1, 0, 0]);
    if (top > .1) tinted++;
    if (top > .5) strong++;
  }
  console.log(file, 'samples', rgb.length / 3, 'top > 10%', tinted, 'top > 50%', strong);
  return tinted;
}
const [before, after] = process.argv.slice(2);
assert.ok(before && after, 'pass the original and updated GLBs');
assert.ok(spots(before) > 0, 'reproduce the specks in #2218');
assert.equal(spots(after), 0, 'no shirt colour on the sampled skin');
