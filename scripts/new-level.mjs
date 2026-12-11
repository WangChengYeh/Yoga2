// npm run new-level <id> [venue] [show]: a new level file, added at the end of the last chapter,
// and the index written again. Then edit its name and lessons (src/levels/README.md).
import { writeFile, readFile, access } from 'node:fs/promises';
const [id, venue = 'arena', show = ''] = process.argv.slice(2);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id || '')) { console.error('usage: npm run new-level <id> [venue] [show]   (id: lower-case words joined by -)'); process.exit(1); }
const file = new URL(`../src/levels/${id}.js`, import.meta.url);
if (await access(file).then(() => true, () => false)) { console.error(`src/levels/${id}.js is there already`); process.exit(1); }
await writeFile(file, `// One level: see src/levels/README.md.
export default Object.freeze({
  id: '${id}', name: '${id}',
  venue: '${venue}',
  show: ${show ? `'${show}'` : 'null'},
  lessons: Object.freeze(['reach']),
});
`);
const chapters = new URL('../src/levels/chapters.js', import.meta.url);
const text = await readFile(chapters, 'utf8'), at = text.lastIndexOf("levels: Object.freeze([");
if (at < 0) { console.error('chapters.js: no chapter found; add the id by hand'); process.exit(1); }
const close = text.indexOf('])', at);
const inside = text.slice(at + 23, close).trim();
await writeFile(chapters, text.slice(0, at + 23) + (inside ? `${inside}, '${id}'` : `'${id}'`) + text.slice(close));
const { levelIndex } = await import('./build-levels-index.mjs');
await writeFile(new URL('../src/levels/index.js', import.meta.url), await levelIndex());
console.log(`Added src/levels/${id}.js to the last chapter. Edit its name and lessons, then npm test.`);
