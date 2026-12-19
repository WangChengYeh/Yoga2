// Issue 1220 (the person: 「16個building, 核心的四個 building 一個是瑜伽、cosplay、建設公司、第四個是廣告公司、其它的都放外圍、
// 廣告公司之後再做」, then 「第四個是寵物店」「寵物店蓋在小鎮正中間留下的那一塊」): the town's middle 2 × 2 lots hold the four core levels and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterMap, TOWN } from '../src/coach/roam/level-layout.js';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';

const order = CHAPTERS.flatMap((c, ci) => c.levels.map(id => ({ ...LEVELS.find(l => l.id === id), chapter: c.id, chapterIndex: ci })));
const gates = chapterMap(order, 'c1', {}, {}).gates;
const inner = Math.abs(TOWN.lots[1]), middle = spot => !spot.hill && spot.block === 0 && Math.abs(spot.x) === inner
  && ((spot.street === TOWN.streets[0] && spot.z < spot.street) || (spot.street === TOWN.streets[1] && spot.z > spot.street));

test('the yoga hall, the Cosplay 館, the 建築公司 and the 寵物店 stand in the middle of the town, nothing else does', () => {
  assert.deepEqual(gates.filter(g => middle(g.spot)).map(g => g.id).sort(), ['company', 'cosplay', 'hall-1', 'pets']);
  assert.deepEqual(LEVELS.filter(l => l.core).map(l => l.id).sort(), ['company', 'cosplay', 'hall-1', 'pets']);
});

test('no two on one lot; the sea levels stay on the sea, the tower on the hill', () => {
  const taken = gates.filter(g => !g.spot.hill).map(g => `${g.spot.x},${g.spot.z}`);
  assert.equal(new Set(taken).size, taken.length);
  for (const id of ['beach-1', 'ocean']) assert.ok(gates.find(g => g.id === id).spot.sea, id);
  assert.ok(gates.find(g => g.id === 'tower').spot.hill);
});
