// Generate the four #2230 visual comparisons from full-head.mjs screenshots.
// Requires sharp and Noto Sans CJK TC. No face retouching or shape warping.
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const sharp = require('sharp');

const [refs, before, after, out] = process.argv.slice(2);
assert.ok(out, 'usage: node compare.cjs <AI folder> <before> <after> <output folder>');

// Pupil midpoint (visible pupil in profile) and approximate scale from the
// original registration in measure.py. Keep the original head tilt on the AI.
// For the additional rear reference, align by the top edges of both ears.
const views = [
  {
    key: 'front', ref: 'ai-front', shot: 'smile-front', title: '正面',
    left: 144, scale: .890, ai: [626, 559], base: [608, 947], bg: '#60b0ac',
    note: '比較瀏海、下顎弧線與頸部寬度。兩版模型使用相同的鏡頭、光線與微笑幅度。',
  },
  {
    key: '45', ref: 'ai-45-flat', shot: 'smile-deg45', title: '斜側面 45°',
    left: 132, scale: 1.1215, ai: [310.5, 375.5], base: [765.5, 948], bg: '#60b0ac', mirror: true,
    note: 'AI 圖為斜側視角，轉頭角度略有不同。兩版模型均以 45° 拍攝，畫面已左右翻轉以便對照。',
  },
  {
    key: 'side', ref: 'ai-side', shot: 'smile-side', title: '側面',
    left: 44, scale: .866, ai: [345, 495], base: [822, 949], bg: '#d7d1d2', mirror: true,
    note: '比較髮髻的位置、後腦弧線與下巴到頸部的過渡。兩版模型的側面圖已左右翻轉以便對照。',
  },
  {
    key: 'back', ref: 'ai-back', shot: 'back', title: '背面',
    left: 132, scale: .918, ai: [628, 528], base: [596, 936], bg: '#e6e5e5',
    note: '背面 AI 圖僅供髮型參考。從髮髻往下看，對照耳後的髮流與後頸髮際線。',
  },
];
const w = 928, h = 1000, y = 1440 - h;
const margin = 64, gap = 30, top = 226;
const W = w * 3 + gap * 2 + margin * 2, H = top + h + 124;
const ink = '#172e37', slate = '#50646c', green = '#006b59', paper = '#faf9f6';

async function screenshot(view, dir) {
  const img = sharp(join(dir, view.shot + '.png'));
  const { width, height } = await img.metadata();
  assert.ok(width === 1200 && height === 1440, 'expected full-head.mjs images');
  const crop = img.extract({ left: view.left, top: y, width: w, height: h });
  if (view.mirror) crop.flop();
  return crop.png().toBuffer();
}

async function reference(view) {
  const img = sharp(join(refs, view.ref + '.png'));
  const { width } = await img.metadata();
  const modelX = view.base[0] - view.left;
  const left = Math.round(view.ai[0] * view.scale - (view.mirror ? w - 1 - modelX : modelX));
  const pad = Math.round(view.base[1] - y - view.ai[1] * view.scale);
  // Only extend the empty background above the original portrait. All three
  // heads share a fixed framing, preserving differences in bun and jaw height.
  const scaled = await img.resize(Math.round(width * view.scale)).png().toBuffer();
  return sharp(scaled).extract({ left, top: 0, width: w, height: h - pad })
    .extend({ top: pad, background: view.bg }).png().toBuffer();
}

async function compare(view, number) {
  const labels = [], panels = [];
  const text = (x, y, s, size, fill = ink, weight = 400, anchor = 'start') =>
    labels.push(`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${s}</text>`);
  text(margin, 91, 'Luna  /  ' + view.title, 76, ink, 700);
  text(W - margin - 243, 87, 'Yoga2   /   #2230', 45, slate, 400, 'end');
  labels.push(`<path d="M${W - margin - 194} 46v47" stroke="#c2cfcc" stroke-width="3"/>`);
  text(W - margin, 87, `0${number} / 04`, 45, slate, 400, 'end');
  for (const [i, name] of ['AI 參考圖', '修正前', '修正後'].entries()) {
    const left = margin + (w + gap) * i;
    labels.push(`<path d="M${left} 130h${w}" stroke="${i === 2 ? green : '#c2cfcc'}" stroke-width="5"/>`);
    text(left, 202, name, 51, i === 2 ? green : ink, 700);
    const input = i ? await screenshot(view, i === 1 ? before : after) : await reference(view);
    panels.push({ input, left, top });
  }
  text(margin, H - 45, view.note, 42, slate);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g font-family="Noto Sans CJK TC, sans-serif">${labels.join('')}</g></svg>`);
  const file = join(out, 'compare-' + view.key + '.jpg');
  await sharp({ create: { width: W, height: H, channels: 3, background: paper } })
    .composite([...panels, { input: svg }]).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toFile(file);
  console.log(file);
}

(async () => {
  await mkdir(out, { recursive: true });
  for (const [i, view] of views.entries()) await compare(view, i + 1);
})().catch(err => { console.error(err); process.exitCode = 1; });
