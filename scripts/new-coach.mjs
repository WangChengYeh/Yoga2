// npm run new-coach -- <id> <name> [woman|man|cat]     e.g.  npm run new-coach -- xiao-an 小安 man
// coaches/<id>.json, a recipe that works, to be changed into the coach wanted. The steps: coaches/README.md.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2), sex = ['woman', 'man', 'cat'].includes(args.at(-1)) ? args.pop() : 'woman', [id, ...words] = args, name = words.join(' ').trim(), root = new URL('../', import.meta.url);
const stop = text => { console.error(text); process.exit(1); };
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id || '') || !name) stop('usage: npm run new-coach -- <id> <name> [woman|man|cat]\n  id: lower-case English (xiao-an); name: what people call the coach (小安)');
const file = new URL(`coaches/${id}.json`, root); if (existsSync(file)) stop(`coaches/${id}.json is there already: choose another id, or change that one`);
const recipe = JSON.parse(await readFile(new URL(`templates/coach/${sex}.json`, root), 'utf8')); recipe.name = name;
await mkdir(new URL('coaches/', root), { recursive: true }); await writeFile(file, JSON.stringify(recipe, null, 2) + '\n');
console.log(`coaches/${id}.json is written. Change it into the coach wanted (coaches/README.md), then:  npm run coach -- ${id}`);
