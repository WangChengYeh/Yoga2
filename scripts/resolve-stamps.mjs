// After a merge with conflicts (git merge -c merge.conflictStyle=diff3): resolves every conflict where one side changed only
// the ?v= version stamps from the common base — the other side's lines win — or where both added lines and one side's
// additions hold the other's whole; leaves the rest. A change's own branch merging
// main (scripts/release.sh --bump --on, #1666) meets this at every release: main changed the stamps, the branch changed code
// next to them. Prints what is left; exit 1 when a real conflict remains (both sides changed the same code).
//   node scripts/resolve-stamps.mjs <file>...
import { readFileSync, writeFileSync } from 'node:fs';
const strip = s => s.replace(/\?v=[\w.-]+/g, '?v=');
export function resolveStamps(text) {
  let left = 0;
  const out = text.replace(/^<<<<<<< [^\n]*\n([\s\S]*?)^\|\|\|\|\|\|\| [^\n]*\n([\s\S]*?)^=======\n([\s\S]*?)^>>>>>>> [^\n]*\n/gm, (whole, ours, base, theirs) => {
    if (strip(theirs) === strip(base)) return ours;
    if (strip(ours) === strip(base)) return theirs;
    if (strip(ours) === strip(theirs)) return ours;
    // Both added the same lines and one side more around them (CHANGELOG: main's new version block, the branch's on top of it).
    if (!base.trim() && strip(ours).includes(strip(theirs))) return ours;
    if (!base.trim() && strip(theirs).includes(strip(ours))) return theirs;
    left++; return whole;
  });
  return { text: out, left };
}
if (process.argv[1]?.endsWith('resolve-stamps.mjs')) {
  let left = 0;
  for (const file of process.argv.slice(2)) { const r = resolveStamps(readFileSync(file, 'utf8')); writeFileSync(file, r.text); if (r.left) { left += r.left; console.log(`${file}: ${r.left} real conflict(s)`); } }
  process.exit(left ? 1 : 0);
}
