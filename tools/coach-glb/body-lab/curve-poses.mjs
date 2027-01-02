// Run the existing bend measurements on the fitted, rigged game character.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Texture } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { bendSkin } from '../../../src/coach/lesson/luna-bend.js';
import { bentBody, holds } from '../../../tests/helpers/bent-body.js';
import { worseThanNow } from '../../../tests/helpers/luna-now.js';
import { PETAL } from '../../../src/coach/model/coaches.js';
import { createClothes } from '../../../src/coach/model/clothes.js';
import { createOutfit } from '../../../src/coach/model/outfit.js';

const id = process.argv[2] || PETAL.id;
const model = await loadCharacter();
let body;
model.traverse(o => { if (o.material?.name === 'Body') body = o; });
// Geometry only. Check the real JPEG bytes, skip GPU texture decoding.
body.material.map = body.material.emissiveMap = new Texture({ width: 4, height: 4 });
bendSkin(model);
assert(body.geometry.userData.lunaBend);
const net = { get(url) {
  const asset = [look, look.shape].find(a => new URL(url).pathname.endsWith('/' + a.file));
  assert(asset);
  const data = readFileSync('public/coaches/' + asset.file);
  assert.equal(data.length, asset.bytes);
  assert(createHash('sha256').update(data).digest('hex').startsWith(asset.sha));
  return data;
} };
const outfit = createOutfit({ coach: () => model, storage: null, net, decode: async () => ({ width: 4, height: 4 }) });
const clothes = createClothes({ lunaOutfit: () => outfit, storage: null, net });
await clothes.arrive(model);
const look = clothes.all('top').find(g => g.id === id && g.shape);
assert(look, 'Choose a Luna mesh outfit ID');
assert(await clothes.wear('top', id));
const places = {};
const result = bentBody(model, { places });
const regressions = worseThanNow(look.shape.sha, places);
console.log(JSON.stringify({ id, samples: holds().length, result, regressions }, null, 2));
assert(result.every(r => ['ok', 'list'].includes(r.state)));
assert.deepEqual(regressions, []);
