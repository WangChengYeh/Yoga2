// issue 2442: the numbers about the levels in the documents are the code's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { GATES_PER_MAP, levelOrder } from '../src/coach/roam/level-layout.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('issue 2442: PLAY_LEVELS lists every level by its number and name, with the size of its packs, and how many a chapter holds', () => {
  const text = read('docs/PLAY_LEVELS.md'), order = levelOrder(LEVELS, CHAPTERS), rows = [...text.matchAll(/^\| (\d+) \| ([^|]+) \|([^\n]*)\|$/gm)];
  assert.deepEqual(rows.map(r => `${r[1]} ${r[2]}`), order.map(l => `${l.number} ${l.name}`));
  assert.match(text, new RegExp(`一章最多 ${GATES_PER_MAP} 關`)); assert.match(read('src/levels/README.md'), new RegExp(`\\(?GATES_PER_MAP\`（${GATES_PER_MAP}）`));
  const packed = id => { const file = `public/shows/${id}/manifest.json`; return existsSync(new URL(`../${file}`, import.meta.url)) ? JSON.parse(read(file)) : null; };
  for (const [i, level] of order.entries()) {
    if (!level.show) continue;
    const of = key => ([...new Set([level.venue, level.show])].reduce((sum, id) => sum + (packed(id)?.[key]?.bytes ?? 0), 0) / 1e6).toFixed(1), full = of('pack'), small = of('packSmall');
    assert.ok(rows[i][3].includes(full === small ? `${full} MB` : `${full}／${small} MB`), `${level.name}: ${full}／${small} MB, not ${rows[i][3]}`);
  }
});

test('issue 2442: the levels README names every field a level file has; the sound checklist has every show with a soundtrack', () => {
  const readme = read('src/levels/README.md'), list = read('docs/SHOW_CHECKLIST.md');
  for (const key of new Set(LEVELS.flatMap(l => Object.keys(l)))) assert.ok(readme.includes(`| \`${key}\` |`), key);
  for (const id of readdirSync(new URL('../public/shows/', import.meta.url))) if (existsSync(new URL(`../public/shows/${id}/audio.mp3`, import.meta.url))) { assert.match(list, new RegExp(`^\\|[^\n]*\\| ${id} \\|`, 'm'), id); assert.match(list, new RegExp(`^✓ ${id} `, 'm'), id); }
});
