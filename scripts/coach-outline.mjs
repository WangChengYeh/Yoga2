// The outline of Luna's face, by numbers: is there a corner in her jaw, and how far did her face move from the one in the app?
//   node scripts/coach-outline.mjs [new.glb]            measures, compares with the record, draws; exit 1 if a rule is not met
//   node scripts/coach-outline.mjs [new.glb] --record   the same, and writes the record when every rule is met
// The record (tools/coach-glb/luna-outline.json) says which GLB was measured and where its outline is. Who changes the model runs this with
// --record before the PR; `npm run check` measures the GLB in the PR again and compares (tests/coach-outline.test.js). Both must pass
// (docs/GLB_CHANGE.md, step 5). No browser, no GPU. Pictures: test-results/coach-outline/outline.svg (grey: the record, blue: this GLB).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadLunaContour, profile } from '../tests/helpers/luna-contour.js';

export const RECORD = new URL('../tools/coach-glb/luna-outline.json', import.meta.url);
// yaw in degrees, both sides of her; mouthClosed 1: lips shut, .21: the smile of the portrait, 0: the whole smile
export const VIEWS = [0, -0, 35, -35, 45, -45, 90, -90].flatMap(angle => [1, .21, 0].map(closed => ({ angle, closed })));
/** From under the lower lip to the chin, mm below the eye. In #2196 a corner stood here, 94–96 mm down, seen from 35–45°. */
export const JAW = { from: 88, to: 103, limit: 30, chord: 3, judged: ({ angle }) => Math.abs(angle) <= 45 };
const EVERY = 3; // mm between two points in the record
export const nameOf = ({ angle, closed }) => `${Object.is(angle, -0) ? '-0' : angle}/${closed}`;
export const shaOf = file => createHash('sha256').update(file).digest('hex');

/** The sharpest corner between two chords of `chord` mm, in degrees, and where it is. */
export function corner(edge, top, step, { from, to, chord } = JAW) {
  const n = Math.round(chord / step), way = i => Math.atan2(edge[i + n] - edge[i], chord), worst = { turn: 0, at: from };
  for (let i = Math.round((from - top) / step) + n; i + n < edge.length && top + (i + n) * step <= to; i++) {
    const turn = Math.abs(way(i) - way(i - n)) * 180 / Math.PI; if (turn > worst.turn) Object.assign(worst, { turn, at: top + i * step });
  }
  return { turn: +worst.turn.toFixed(1), at: worst.at };
}

export async function measure(path) {
  const contour = await loadLunaContour(path), views = {};
  for (const v of VIEWS) {
    const { edge, top, step } = profile(contour, v.angle, v.closed), points = [];
    for (let i = 0; i < edge.length; i += EVERY / step) points.push(+edge[i].toFixed(2));
    views[nameOf(v)] = { ...(JAW.judged(v) ? { jaw: corner(edge, top, step) } : {}), top, points };
  }
  return { glb: shaOf(readFileSync(path)), every: EVERY, views };
}

export const failures = ({ views }) => Object.entries(views).filter(([, v]) => v.jaw && !(v.jaw.turn <= JAW.limit))
  .map(([name, { jaw }]) => `${name}: a corner of ${jaw.turn}° in the jaw, ${jaw.at} mm below the eye (limit ${JAW.limit}°)`);

/** How far two outlines are apart, mm: the largest, and how far down it is. Only as far down as both go. */
export function apart(a, b, every = EVERY) {
  const worst = { mm: 0, at: a.top };
  for (let i = 0; i < Math.min(a.points.length, b.points.length); i++) { const mm = Math.abs(a.points[i] - b.points[i]); if (mm > worst.mm) Object.assign(worst, { mm: +mm.toFixed(2), at: a.top + i * every }); }
  return worst;
}

export function draw(now, was) {
  const W = 250, H = 500, cols = VIEWS.length / 3, line = ({ top, points }, mid) => points.map((x, i) => `${(W / 2 + (x - mid) * 2.4).toFixed(1)},${(170 + (top + i * EVERY) * 2.4).toFixed(1)}`).join(' ');
  const parts = VIEWS.map((v, k) => {
    const a = now.views[nameOf(v)], b = was?.views[nameOf(v)], mid = (Math.min(...a.points) + Math.max(...a.points)) / 2, y = a.jaw && a.jaw.turn > JAW.limit ? a.jaw.at : null;
    return `<g transform="translate(${Math.floor(k / 3) * W} ${(k % 3) * H})"><rect width="${W - 6}" height="${H - 6}" fill="#fff"/><text x="10" y="26" font-size="17">${nameOf(v)}${a.jaw ? `  jaw ${a.jaw.turn}°` : ''}</text>`
      + (b ? `<polyline points="${line(b, mid)}" fill="none" stroke="#b0b0b0" stroke-width="3"/>` : '') + `<polyline points="${line(a, mid)}" fill="none" stroke="#1769aa" stroke-width="1.6"/>`
      + (y === null ? '' : `<circle cx="${(W / 2 + (a.points[Math.round((y - a.top) / EVERY)] - mid) * 2.4).toFixed(1)}" cy="${(170 + y * 2.4).toFixed(1)}" r="9" fill="none" stroke="#d42" stroke-width="2.5"/>`) + '</g>';
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * W}" height="${3 * H}" viewBox="0 0 ${cols * W} ${3 * H}" font-family="system-ui, sans-serif"><rect width="100%" height="100%" fill="#dde4e0"/>${parts.join('\n')}</svg>\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const path = process.argv.slice(2).find(a => !a.startsWith('--')) || 'public/models/luna-v2.glb';
  let was = null; try { was = JSON.parse(readFileSync(RECORD, 'utf8')); } catch { /* the first record */ }
  const now = await measure(path), bad = failures(now);
  console.log(`${path}  ${now.glb.slice(0, 16)}\nthe record: ${was ? was.glb.slice(0, 16) + (was.glb === now.glb ? ' (this GLB)' : '') : 'none'}\n`);
  for (const v of VIEWS) {
    const n = nameOf(v), { jaw } = now.views[n], far = was && apart(now.views[n], was.views[n]);
    console.log(`${jaw && jaw.turn > JAW.limit ? 'FAIL' : jaw ? ' ok ' : '  - '}  ${n.padEnd(9)} ${(jaw ? `jaw ${jaw.turn}° at ${jaw.at} mm` : 'not judged').padEnd(24)} ${far ? `moved ${far.mm} mm at most, ${far.at} mm from the eye` : ''}`);
  }
  mkdirSync('test-results/coach-outline', { recursive: true }); writeFileSync('test-results/coach-outline/outline.svg', draw(now, was));
  console.log(`\n${bad.length ? `${bad.length} rule(s) not met` : 'the outline is OK'}. Now look at test-results/coach-outline/outline.svg`);
  if (process.argv.includes('--record')) { if (bad.length) console.log('not recorded'); else { writeFileSync(RECORD, JSON.stringify(now, null, 1).replace(/\n\s+(-?[\d.]+,?)(?=\n)/g, ' $1').replace(/\n\s+\]/g, ' ]') + '\n'); console.log('recorded in tools/coach-glb/luna-outline.json'); } }
  process.exit(bad.length ? 1 : 0);
}
