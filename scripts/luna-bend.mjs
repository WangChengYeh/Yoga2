// Packs ChatGPT's bent shapes of Luna (tools/coach-glb/body-lab/c5, issue 2949) into src/coach/lesson/luna-bend-data.js, for src/coach/lesson/luna-bend.js.
//   node scripts/luna-bend.mjs          write it
//   node scripts/luna-bend.mjs --check  only say whether it is up to date
// Nothing is decided here: every number is theirs. Offsets are kept to a hundredth of a millimetre.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url), from = new URL('tools/coach-glb/body-lab/c5/', root), out = new URL('src/coach/lesson/luna-bend-data.js', root);
const read = (name) => readFileSync(new URL(name, from), 'utf8'), UNIT = 100; // offsets: 1/100 mm
const { reference, kneeTargets } = await import(`data:text/javascript;base64,${Buffer.from(`${read('c5.mjs')}\nexport { reference, kneeTargets };`).toString('base64')}`);
const rest = JSON.parse(read('body.json')), sweep = JSON.parse(read('tree-sweep.json'));

const pack = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const whole = (rows) => ({ at: pack(Uint16Array.from(rows, (r) => r[0])), to: pack(Float32Array.from(rows.flatMap((r) => r.slice(1)))) });
const small = (rows) => Int16Array.from(rows.flatMap((r) => r.slice(1)), (mm) => { const n = Math.round(mm * UNIT); if (Math.abs(n) > 32767) throw Error(`an offset of ${mm} mm does not fit`); return n; });
const sides = (o, one) => Object.fromEntries(['Left', 'Right'].map((side) => [side, one(o[side])]));
const data = {
  unit: UNIT, position: whole(rest.POSITION), normal: whole(rest.NORMAL), bent: whole(reference),
  contact: Object.fromEntries(Object.entries(kneeTargets).map(([id, o]) => [id, sides(o, (rows) => ({ at: pack(Uint16Array.from(rows, (r) => r[0])), by: pack(small(rows)) }))])),
  // the tree: at each of the knee's degrees, one row for every point any of them moves
  tree: sides(sweep, (keys) => { const at = [...new Set(keys.flatMap(([, rows]) => rows.map((r) => r[0])))].sort((a, b) => a - b);
    return { at: pack(Uint16Array.from(at)), degrees: keys.map(([d]) => d), by: keys.map(([, rows]) => { const of = new Map(rows.map((r) => [r[0], r])); if (of.size !== rows.length) throw Error('a point twice at one degree'); return pack(small(at.map((i) => of.get(i) ?? [i, 0, 0, 0]))); }) }; }),
};
const text = `// Made by scripts/luna-bend.mjs from tools/coach-glb/body-lab/c5; never changed by hand.\nexport const LUNA_BEND = ${JSON.stringify(data)};\n`;
if (process.argv.includes('--check')) { if (readFileSync(out, 'utf8') !== text) { console.error('luna-bend-data.js is not what the tools give: node scripts/luna-bend.mjs'); process.exitCode = 1; } else console.log('luna-bend-data.js is up to date'); }
else { writeFileSync(out, text); console.log(`${fileURLToPath(out)}: ${(text.length / 1024).toFixed(0)} KB`); }
