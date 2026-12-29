// The coach's body beside real women, part by part:  node scripts/real-body.mjs [path/to.glb] [--write]
// Prints what she measures, the suggested value, the range let through and the difference; exits 1 when a part is outside its range and is not one
// already known on Luna (WAITING in tests/helpers/real-body.js). --write puts the table in docs/REAL_BODY.md. The numbers are a reference (docs/REAL_BODY.md).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { loadCharacter } from '../tests/helpers/character.js';
import { cells, comparable, HEAD, markdown, realBody } from '../tests/helpers/real-body.js';

const args = process.argv.slice(2), path = args.find((a) => !a.startsWith('--')) || 'public/models/luna-v2.glb', DOC = 'docs/REAL_BODY.md';
if (!comparable(path)) { console.log(`${path}: 不比，真人數字都是女性的`); process.exit(0); }
const file = readFileSync(path), jpeg = await import('jpeg-js').then((m) => m.default || m, () => null);
const rows = realBody(await loadCharacter(path), file, jpeg && ((d) => jpeg.decode(d, { maxMemoryUsageInMB: 1024 }))), sha = createHash('sha256').update(file).digest('hex');
console.log(`${path}（SHA-256 ${sha.slice(0, 12)}）  單位：毫米`);
console.log(HEAD.join(' ｜ ')); for (const r of rows) console.log(cells(r).join(' ｜ ').replaceAll('**', ''));
for (const r of rows.filter((q) => q.done)) console.log(`${r.part}${r.what}：已經在範圍內，請把 WAITING 的 ${r.id} 拿掉`);
const count = (s) => rows.filter((r) => r.state === s).length;
console.log(`${rows.length} 項：在範圍內 ${count('ok')}，已知等修 ${count('wait')}，沒過 ${count('FAIL')}，只列出 ${count('list')}${count('none') ? `，沒量到 ${count('none')}（要裝 jpeg-js）` : ''}`);
if (args.includes('--write')) {
  const doc = readFileSync(DOC, 'utf8'), put = `<!-- real-body -->\n量的檔案：\`${path}\`，SHA-256 \`${sha.slice(0, 12)}…\`。單位：毫米。\n\n${markdown(rows)}\n<!-- /real-body -->`;
  writeFileSync(DOC, doc.replace(/<!-- real-body -->[\s\S]*<!-- \/real-body -->/, () => put)); console.log(`寫進 ${DOC}`);
}
process.exit(count('FAIL') ? 1 : 0);
