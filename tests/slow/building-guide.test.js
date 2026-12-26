// Not a unit test: a whole copy of the app, built in by src/buildings/README.md (npm run test:slow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { townCopy } from '../helpers/building-api.js';

test('issue 2438: built by the guide the check passes: a building with no show, and one named as a block of the kit or a word of the language', async () => {
  const town = await townCopy();
  try {
    for (const [id, name] of [['box', '試做一'], ['class', '試做二']]) {
      const made = town.run('scripts/new-building.mjs', id, name); assert.ok(made.ok, made.text);
      const level = join(town.dir, 'src/levels', `${id}.js`), was = await readFile(level, 'utf8'), is = was.replace(`show: '${id}'`, 'show: null'); assert.notEqual(is, was);
      const missing = (await rm(join(town.dir, 'src/shows', `${id}.js`)), town.run('scripts/building.mjs', id, '--no-pictures')); assert.ok(!missing.ok, 'a show that is asked for and not there'); assert.match(missing.text, /show: null/);
      await writeFile(level, is);
    }
    for (const id of ['box', 'class']) { const r = town.run('scripts/building.mjs', id, '--no-pictures'); assert.ok(r.ok, r.text); assert.match(r.text, /no show/); }
  } finally { await town.done(); }
});
