// npm run new-building -- <id> <name> [--play]      e.g.  npm run new-building -- aquarium 水族館
// --play: its show asks the person what to do next (show-kit/play.js) instead of playing 30 seconds.
// A whole new place on the town map, complete and working, to be changed into what is wanted: its building (src/buildings/),
// the place (src/venues/), the show (src/shows/) and the level (src/levels/), from templates/building/. Then
// `npm run building -- <id>` makes its sound and files, checks it and draws it. The steps: src/buildings/README.md.
import { readFile, writeFile, access } from 'node:fs/promises';
import { GATES_PER_MAP } from '../src/coach/roam/level-layout.js';
import { levelIndex, buildingIndex } from './build-levels-index.mjs';

const asks = process.argv.includes('--play'), [id, ...words] = process.argv.slice(2).filter(a => a !== '--play'), name = words.join(' ').trim(), root = new URL('../', import.meta.url);
const stop = text => { console.error(text); process.exit(1); };
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id || '') || !name) stop('usage: npm run new-building -- <id> <name>\n  id: lower-case English words joined by - (aquarium, tea-house); name: what people see and say (水族館)');
if (['index', 'kit', 'chapters', 'hall', 'pool'].includes(id)) stop(`The id ${id} is taken by the app itself: choose another.`);
if (/['`\\]/.test(name) || [...name].length > 8) stop('name: at most 8 characters, without quotes (it goes on the sign over the door)');
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const files = { level: 'levels', building: 'buildings', venue: 'venues', show: 'shows' };
for (const dir of Object.values(files)) if (await access(new URL(`src/${dir}/${id}.js`, root)).then(() => true, () => false)) stop(`src/${dir}/${id}.js is there already: choose another id`);
const { LEVELS } = await import('../src/levels/index.js'); if (LEVELS.some(l => l.name === name)) stop(`There is a ${name} already: choose another name (people go there by saying it).`);

const fn = id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
for (const [file, dir] of Object.entries(files)) {
  const text = await readFile(new URL(`templates/building/${asks && file === 'show' ? 'play' : file}.js`, root), 'utf8');
  await writeFile(new URL(`src/${dir}/${id}.js`, root), text.replaceAll('__ID__', id).replaceAll('__NAME__', name).replaceAll('__FN__', fn).replace(/\?v=0\.0\.0/g, `?v=${version}`));
}
// The end of the last chapter; a chapter is one map, and a full one is followed by a new one.
const path = new URL('src/levels/chapters.js', root); let text = await readFile(path, 'utf8');
const lists = [...text.matchAll(/levels: Object\.freeze\(\[([^\]]*)\]\)/g)], last = lists.at(-1), count = last[1].split(',').filter(s => s.trim()).length;
if (count < GATES_PER_MAP - 1) { const end = last.index + last[0].lastIndexOf('])'); text = `${text.slice(0, end)}${count ? ', ' : ''}'${id}'${text.slice(end)}`; }
else { const n = lists.length + 1, end = text.lastIndexOf(']);'); text = `${text.slice(0, end)}  Object.freeze({ id: 'c${n}', name: '第${'一二三四五六七八九十'[n - 1] || n}章', levels: Object.freeze(['${id}']) }),\n${text.slice(end)}`; }
await writeFile(path, text);
await writeFile(new URL('src/levels/index.js', root), await levelIndex());
await writeFile(new URL('src/buildings/index.js', root), await buildingIndex());
console.log(`「${name}」 (${id}) is on the map. Now change these into what is wanted:
  src/buildings/${id}.js   the building on the town map
  src/venues/${id}.js      the place inside
  src/shows/${id}.js       ${asks ? 'the show that asks: its questions, what she does, its endings and its music' : 'the 30-second show, its captions and its music'}
and after each change:  npm run building -- ${id}`);
