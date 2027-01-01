import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { looksOf } from './looks.js';
import { ALL_LESSONS } from '../../src/courses/index.js';

// The lists of every mode, and one coach looked at in all of them (tests/looks.test.js and, for the time a file may take, tests/looks-big-head.test.js).
export const SHOWS = Object.fromEntries(await Promise.all(readdirSync('src/shows').filter((f) => f.endsWith('.js')).map(async (f) => [f.slice(0, -3), (await import(`../../src/shows/${f}`)).default])));
export const SONGS = SHOWS.nightclub.songs, LESSONS = Object.values(ALL_LESSONS);
// head: the most (cm) an arm may lie in the head, in lessons and songs, and in shows. What is over 4 is a fault that is known and waits for its fix: in a show the arms do not go
// round a head wider than the shoulders yet. These numbers only get smaller.
const COACHES = { luna: ['public/models/luna-v2.glb', 4, 4], man: ['public/coaches/man.glb', 4, 5], orange: ['public/coaches/orange.glb', 16, 33], 'da-fei-yu': ['public/coaches/da-fei-yu.glb', 22, 27] };
const SKIRT = { hemInLeg: 6, open: 22, long: 2.2 };
export async function looksRight(who) {
  const [path, lesson, show] = COACHES[who];
  const looks = await looksOf(path), bad = [], check = (where, list, head) => { for (const r of list) { const wrong = [r.head > head && `an arm ${r.head.toFixed(0)} cm in the head`, ...Object.keys(r.skirt ? SKIRT : {}).map((k) => r.skirt[k] > SKIRT[k] && `skirt ${k} ${r.skirt[k].toFixed(1)}`)].filter(Boolean); if (wrong.length) bad.push(`${where} 「${r.name}」 ${r.t.toFixed(2)} s: ${wrong.join(', ')}`); } };
  for (const l of LESSONS) check('lesson', looks.lesson(l), lesson); for (const s of SONGS) if (s.keyPoses) check(s.id, looks.song(s, who), lesson); for (const [id, s] of Object.entries(SHOWS)) if (id !== 'nightclub') check(id, await looks.show(s), show);
  assert.equal(looks.skirted, who === 'da-fei-yu'); assert.deepEqual(bad.slice(0, 20), [], `${bad.length} poses`);
}
