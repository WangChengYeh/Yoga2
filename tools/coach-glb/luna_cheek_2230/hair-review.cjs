// Place the original renders side by side. No colour or exposure correction.
const process = require('node:process');
const { Buffer } = require('node:buffer');
const { join } = require('node:path');
const { mkdir } = require('node:fs/promises');
const sharp = require('sharp');

const [a, b, candidate, oldTown, town, out] = process.argv.slice(2);
const views = ['front', 'deg45', 'side'];

async function sheet(file, labels, rows, width, height, shot) {
  const panels = [];
  for (const [col, label] of labels.entries()) {
    const left = col * (width + 6);
    const colour = col === labels.length - 1 ? '#00654f' : '#132e37';
    const svg = `<svg width="${width}" height="70" xmlns="http://www.w3.org/2000/svg">
      <text x="18" y="48" font-family="Noto Sans CJK TC" font-size="33" font-weight="700" fill="${colour}">${label}</text></svg>`;
    panels.push({ input: Buffer.from(svg), left, top: 0 });
    for (let row = 0; row < rows; row++) {
      const input = await shot(col, row).png().toBuffer();
      panels.push({ input, left, top: 70 + (height + 6) * row });
    }
  }
  const create = { width: labels.length * (width + 6) - 6, height: 70 + rows * (height + 6) - 6, channels: 3, background: '#f8f7f3' };
  await sharp({ create }).composite(panels).jpeg({ quality: 96, chromaSubsampling: '4:4:4' }).toFile(join(out, file));
}

async function main() {
  await mkdir(out, { recursive: true });
  await sheet('hair.jpg', ['甲  #2346', '乙  #2348', '本版  /  乙版續修'], 3, 672, 720, (col, row) =>
    sharp(join([a, b, candidate][col], 'smile-' + views[row] + '.png'))
      .extract({ left: [271, 173, 140][row], top: row === 0 ? 490 : 520, width: 672, height: 720 }).flop(row > 0));
  await sheet('town-before-after.jpg', ['乙  #2348', '本版  /  乙版續修'], 1, 710, 1400, col =>
    sharp(join([oldTown, town][col], 'front.png')));
  await sheet('town.jpg', ['正面', '斜側 45°', '側面'], 1, 710, 1400, col =>
    sharp(join(town, views[col] + '.png')));
}
main();
