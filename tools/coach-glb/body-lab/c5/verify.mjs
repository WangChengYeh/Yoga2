// Run in a separate process from the unmodified online model.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { bentBody, worse } from '../../../../tests/helpers/bent-body.js';
import { coachMotionAt } from '../../../../src/coach/lesson/course.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import { recorded } from '../../../../tests/helpers/luna-now.js';

const input = process.argv[2];
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
assert.equal(hash(input), 'd9e5c17d8e2558b121abe41c66cca31fec7398f626524230958f20cc1ec93476');
const baseline = recorded();
assert.equal(baseline.sha256, hash('public/models/luna-v2.glb'), 'mismatched release record');
assert.equal(baseline.sha256, 'ee0df64579958eae72cde3e1c9ad7816024de98211fffe58a9de0501df558729');
const model = await loadCharacter(input);
let body;
model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') body = o; });
const {position, normal} = body.geometry.attributes;
const signature = () => createHash('sha256').update(position.array).update(normal.array).digest('hex');
const original = signature(), pose = prepareStandingCoach(model);
assert.equal(typeof pose.reset, 'function', 'use --loader ./tools/coach-glb/body-lab/c5/preview-loader.mjs');
function play(id, t) {
  pose(t, id, coachMotionAt(id, t));
  return signature();
}
const cases = [['y1-tree',12],['y1-child',48.5],['y1-squat',13],['y1-warrior-2',54.5],['y1-triangle',52]];
const seen = cases.map(([id,t]) => play(id,t));
assert.equal(new Set([original,...seen]).size, cases.length+1);
assert.equal(play('y1-mountain',0), original);
for (let i=cases.length-1; i>=0; --i) assert.equal(play(...cases[i]), seen[i], cases[i].join(' '));
pose.reset();
assert.equal(signature(), original);
const places = {};
const rows = bentBody(await loadCharacter(input), {places});
const regressions = worse(baseline.places, places);
console.log(JSON.stringify({baseline:baseline.sha256, model:hash(input), places, regressions},null,2));
assert.deepEqual(rows.filter(r => !['ok','list'].includes(r.state)), []);
assert.deepEqual(regressions, []);
for (const key of Object.keys(baseline.places)) assert.ok(Number.isFinite(places[key]),key);
