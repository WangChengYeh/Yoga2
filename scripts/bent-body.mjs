// The outline of the coach's knees, calves, seat and elbows beside real women, standing and at the hold of every movement:  node scripts/bent-body.mjs [path/to.glb] [--write]
// Exits 1 when one is outside the range of real women and is not one already known on Luna (BENT_WAITING in tests/helpers/bent-body.js).
// --write puts the table in docs/REAL_BODY.md. Where the numbers come from, and the photographs: docs/REAL_BODY.md.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { loadCharacter } from '../tests/helpers/character.js';
import { BENT_HEAD, bentBody, bentCells, bentMarkdown } from '../tests/helpers/bent-body.js';
import { comparable } from '../tests/helpers/real-body.js';

const args = process.argv.slice(2), path = args.find((a) => !a.startsWith('--')) || 'public/models/luna-v2.glb', DOC = 'docs/REAL_BODY.md';
if (!comparable(path)) { console.log(`${path}: 不比，真人數字都是女性的`); process.exit(0); }
const rows = bentBody(await loadCharacter(path)), sha = createHash('sha256').update(readFileSync(path)).digest('hex'), count = (s) => rows.filter((r) => r.state === s).length;
console.log(`${path}（SHA-256 ${sha.slice(0, 12)}）`); console.log(BENT_HEAD.join(' ｜ ')); for (const r of rows) console.log(bentCells(r).join(' ｜ '));
for (const r of rows) if (r.where) console.log(`${r.id}：右 ${r.where.right}；左 ${r.where.left}`);
for (const r of rows.filter((q) => q.done)) console.log(`${r.part}：已經在範圍內，請把 BENT_WAITING 的 ${r.id} 拿掉`);
console.log(`${rows.length} 項：在範圍內 ${count('ok')}，已知等修 ${count('wait')}，沒過 ${count('FAIL')}，只列出 ${count('list')}${count('none') ? `，沒量到 ${count('none')}` : ''}`);
if (args.includes('--write')) {
  const put = `<!-- bent-body -->\n量的檔案：\`${path}\`，SHA-256 \`${sha.slice(0, 12)}…\`。\n\n${bentMarkdown(rows)}\n<!-- /bent-body -->`;
  writeFileSync(DOC, readFileSync(DOC, 'utf8').replace(/<!-- bent-body -->[\s\S]*<!-- \/bent-body -->/, () => put)); console.log(`寫進 ${DOC}`);
}
process.exit(count('FAIL') ? 1 : 0);
