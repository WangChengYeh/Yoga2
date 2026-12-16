// Not a unit test: a whole copy of the app for each version of the buildings' interface (npm run test:slow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { townWithExample, measure, differences, fixture } from '../helpers/building-api.js';

const { versions } = JSON.parse(readFileSync(new URL('../../templates/building/api.json', import.meta.url), 'utf8'));
const HOW = '\nBuildings already made use it, also in forks we cannot see. Keep the old name and behaviour working and add the new one beside it (docs/YOGA_CITY_BUILDING.md 「相容」).';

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
