// node certify.mjs ranges.jsonl > /tmp/Elbows.lean
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(line => JSON.parse(line));
if (rows.length !== 2) throw new Error('Expected both elbows');
console.log(readFileSync(new URL('Bounds.lean', import.meta.url), 'utf8'));
for (const side of ['Right', 'Left']) {
  const { bins, stats } = rows.find(row => row.stats.side === side);
  if (bins.length !== 181 || !stats.faces || stats.samples !== 181*360+2466 ||
      bins.reduce((total, b) => total+b.n, 0) !== stats.samples) throw new Error('Incomplete sweep');
  bins.forEach(({ n, low, high, cos, mm }, angle) => {
    const args = [n, Math.floor(low*1e6), Math.ceil(high*1e6), Math.floor(cos*1e6), Math.ceil(mm*1000)];
    if (!args.every(Number.isSafeInteger)) throw new Error('Invalid measurement');
    console.log('theorem ' + side + angle + ' : safeBin ' +
      args.map(x => x < 0 ? '(' + x + ')' : x).join(' ') + ' = true := by decide');
  });
}
