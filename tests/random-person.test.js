import { test } from 'node:test'; import assert from 'node:assert/strict';
import { choose, dice, NEVER } from '../scripts/random-person/choose.mjs';

const SEEN = [{ kind: 'button', id: 'report-problem', name: '回報問題' }, { kind: 'button', id: 'local-ai-redownload', name: '重新下載' }, { kind: 'button', id: 'stage-play', name: '開始帶練' }, { kind: 'kitten', name: 'hall:0', points: [[1, 1]] }, { kind: 'level', name: 'house-1', points: [[2, 2]] }];
const walk = (seed, n = 400) => { const roll = dice(seed), picked = new Map(); return Array.from({ length: n }, () => choose(SEEN, roll, picked)); };

test('the same seed walks the same way, so what it found can be walked to again', () => {
  assert.deepEqual(walk(7).map(o => o.name), walk(7).map(o => o.name)); assert.notDeepEqual(walk(7).map(o => o.name), walk(8).map(o => o.name));
});
test('it never sends a report and never starts a big download, and gets round to everything else', () => {
  const did = walk(3); assert.equal(did.some(o => o.kind === 'button' && NEVER.test(o.id)), false);
  for (const kind of ['button', 'kitten', 'level', 'turn', 'zoom', 'say', 'watch', 'memory', 'slow', 'reload']) assert.ok(did.some(o => o.kind === kind), kind);
});
test('only what is to be seen can be chosen', () => { const roll = dice(1); for (let i = 0; i < 200; i++) assert.ok(!['kitten', 'level'].includes(choose([], roll).kind)); });
