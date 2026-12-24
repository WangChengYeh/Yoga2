// Draw the same geometry as the regression tests, without a browser or a GPU.
// node scripts/luna-contour.mjs [path/to.glb] [output-directory]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadLunaContour, profile } from '../tests/helpers/luna-contour.js';

const contour = await loadLunaContour(process.argv[2]);
const out = process.argv[3] || 'test-results/luna-contour';
mkdirSync(out, { recursive: true });
const paths = [], labels = ['正面左緣', '正面右緣', '+45°', '−45°', '+90°', '−90°'];
const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="1570" height="1224" viewBox="0 0 1570 1224">
<title>Luna 臉部輪廓點圖</title>
<rect width="1570" height="1224" fill="#f7f8f6"/>
<g fill="#132e36" font-family="Noto Sans CJK TC, system-ui, sans-serif" font-size="24">
<text x="32" y="62" font-size="38" font-weight="bold">Luna　輪廓點圖</text>
<text x="484" y="60">同一比例，外側朝左　｜　虛線為眼高</text>
<circle cx="1190" cy="51" r="10" fill="#d44b27"/><text x="1210" y="60">凹點</text>
<circle cx="1370" cy="51" r="10" fill="#007a8d"/><text x="1390" y="60">凸點</text>`];
for (const [row, closed] of [0.21, 1].entries()) {
  for (const [col, angle] of [0, -0, 45, -45, 90, -90].entries()) {
    const { edge, points, top, step } = profile(contour, angle, closed);
    const label = labels[col] + (closed === 1 ? '　閉唇' : '　微笑');
    const samples = Array.from(edge, (x, i) => [x, top + i * step]);
    paths.push({ label, angle, closed, points, samples });
    // Use the same scale on both axes. Only translate to centre each view.
    const mid = (Math.min(...edge) + Math.max(...edge)) / 2;
    const X = x => (120 + (x - mid) * 2.5).toFixed(2);
    const Y = y => (215 + y * 2.5).toFixed(2);
    svg.push(`<g transform="translate(${25 + col * 255} ${95 + row * 540})">
      <rect width="240" height="525" fill="white"/>
      <text x="120" y="37" text-anchor="middle" font-size="21">${label}</text>
      <path d="M12 215H228" stroke="#73878c" stroke-width="1.5" stroke-dasharray="7 5"/>
      <polyline points="${samples.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')}" fill="none" stroke="#285862" stroke-width="1.4"/>`);
    for (let i = 0; i < samples.length; i += 6) {
      const [x, y] = samples[i];
      svg.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="2.3" fill="#285862"/>`);
    }
    for (const { kind, x, y } of points) {
      const mark = kind === 'hollow' ? '#d44b27' : '#007a8d';
      svg.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="5.8" fill="${mark}" stroke="white" stroke-width="1.3"><title>${kind} (${x.toFixed(2)}, ${y}) mm</title></circle>`);
    }
    svg.push('</g>');
  }
}
svg.push('<text x="32" y="1202" font-size="22">每 0.5 mm 取樣，每 3 mm 畫一小點。大點標示起伏達 0.4 mm 的轉折。座標以鏡頭投影平面為準。</text></g></svg>');
writeFileSync(join(out, 'points.svg'), svg.join('\n'));
writeFileSync(join(out, 'points.json'), JSON.stringify(paths) + '\n');
console.log(`Wrote ${paths.length} contours and ${paths.reduce((n, p) => n + p.points.length, 0)} turns in ${out}`);
