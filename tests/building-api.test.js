// The interface of buildings is kept (the person, 2026-12-16: 「把 API 介面守護先」): a building someone made, also one
// still in their fork, works in every later app. templates/building/api.json lists the interface by version; each
// version has an example building nobody edits (tests/fixtures/building-api/<version>/) that uses all of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { townWithExample, measure, differences, fixture } from './helpers/building-api.js';
import { HITS, MOODS } from '../scripts/building-sound.mjs';
import { POSES } from '../src/show-kit/poses.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), { now, versions } = JSON.parse(read('templates/building/api.json'));
const HOW = '\nBuildings already made use it, also in forks we cannot see. Keep the old name and behaviour working and add the new one beside it (docs/YOGA_CITY_BUILDING.md 「相容」).';

test('building interface: every name promised is still there, and every name there is promised', async () => {
  const promised = Object.values(versions).reduce((all, v) => { for (const [k, names] of Object.entries(v)) (all[k] ||= []).push(...names); return all; }, {});
  const INSIDE = { 'src/show-kit/story.js': ['fillKeys', 'AIR'] }; // used by the checks, not for a building
  const is = { poses: Object.keys(POSES), moods: Object.keys(MOODS), sounds: Object.keys(HITS) };
  for (const file of Object.keys(promised).filter(k => k.startsWith('src/'))) is[file] = Object.keys(await import(`../${file}`)).filter(n => !INSIDE[file]?.includes(n));
  const { place } = await import('../src/show-kit/place.js'); is.place = Object.keys(place({ THREE: await import('three'), name: 'x' }));
  for (const [where, names] of Object.entries(is)) {
    assert.deepEqual(promised[where].filter(n => !names.includes(n)), [], `${where}: taken away or renamed.${HOW}`);
    assert.deepEqual(names.filter(n => !promised[where].includes(n)), [], `${where}: new and not written down. Add it to templates/building/api.json under the next second number, with an example building for it.`);
  }
  const { scripts } = JSON.parse(read('package.json')); for (const c of promised.commands) assert.ok(scripts[c], `npm run ${c} is gone.${HOW}`);
});

test('building interface: each version has its example, which uses every name of it', () => {
  assert.equal(Object.keys(versions).at(-1), now); const major = now.split('.')[0];
  assert.match(read('templates/building/level.js'), new RegExp(`\\bapi: ${major}\\b`), 'templates/building/level.js: api');
  for (const [version, parts] of Object.entries(versions)) {
    const text = ['level', 'building', 'venue', 'show'].map(f => readFileSync(`${fixture(version)}/${f}.js`, 'utf8')).join('\n');
    for (const [where, names] of Object.entries(parts)) if (!['commands', 'moods'].includes(where)) for (const n of names) assert.match(text, new RegExp(`\\b${n}\\b`), `the example of ${version} does not use ${where}: ${n}`);
    assert.ok(existsSync(`${fixture(version)}/measured.json`), `node tests/helpers/building-api.js ${version}`);
  }
});

// The whole way: a copy of this app, the example put on its map with the commands people use, the checks they run, and
// then she, the camera, the place and the building measured against the day the version was made.
for (const version of Object.keys(versions)) test(`building interface ${version}: a building made then still goes on the map and looks the same`, async () => {
  const town = await townWithExample(version);
  try {
    const r = town.run('scripts/building.mjs', 'api-example', '--no-pictures'); assert.ok(r.ok, `npm run building:\n${r.text}${HOW}`);
    const was = JSON.parse(readFileSync(`${fixture(version)}/measured.json`, 'utf8')), is = JSON.parse(JSON.stringify(await measure(town)));
    const found = differences(was, is, .05); // 5 cm: an adjusted Luna may stand a little differently
    assert.deepEqual(found.slice(0, 8).map(([where, a, b]) => `${where}: was ${a}, is ${b}`), [], `${found.length} things are not as they were.${HOW}`);
  } finally { await town.done(); }
});
