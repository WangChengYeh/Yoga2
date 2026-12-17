// npm run new-level <id> [venue] [show]: a new level file, added at the end of the last chapter,
// and the index written again. Then edit its name (src/levels/README.md).
import { writeFile, access } from 'node:fs/promises';
const [id, venue = 'arena', show = ''] = process.argv.slice(2);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id || '')) { console.error('usage: npm run new-level <id> [venue] [show]   (id: lower-case words joined by -)'); process.exit(1); }
const file = new URL(`../src/levels/${id}.js`, import.meta.url);
if (await access(file).then(() => true, () => false)) { console.error(`src/levels/${id}.js is there already`); process.exit(1); }
await writeFile(file, `// One level: see src/levels/README.md.
export default Object.freeze({
  id: '${id}', name: '${id}',
  venue: '${venue}',
  show: ${show ? `'${show}'` : 'null'},
});
`);
const { writeLists } = await import('./build-levels-index.mjs'); await writeLists();
console.log(`Added src/levels/${id}.js to the last chapter. Edit its name, then npm test.`);
