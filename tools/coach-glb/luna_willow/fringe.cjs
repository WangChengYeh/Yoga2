// The brows use the top 136 rows. The three strand swatches below share
// the same base colour even where their alpha falls to zero (mip filtering).
const fs = require('node:fs');
const process = require('node:process');
const { PNG } = require('pngjs');
const png = PNG.sync.read(fs.readFileSync(0));
const a = png.data;
for (let i = 4 * png.width * 140; i < a.length; i += 4) {
  const k = Math.max(-18, Math.min(32, (a[i] - 45) * .66));
  a[i] = Math.round(49 + k);
  a[i + 1] = Math.round(30 + k * .67);
  a[i + 2] = Math.round(21 + k * .5);
  a[i + 3] = Math.min(255, Math.round(a[i + 3] * 1.28));
}
process.stdout.write(PNG.sync.write(png));
