import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkedAt, documents, named } from '../scripts/docs-behind.mjs';

test('issue 1668: the documents that follow the code say which version they were read against, never one still to come', () => {
  const now = JSON.parse(readFileSync('package.json', 'utf8')).version.split('.').map(Number), files = documents();
  for (const f of ['docs/FEATURES.md', 'docs/PLAY_LEVELS.md', 'docs/VOICE.md', 'docs/POSE_EVALUATION.md']) assert.ok(files.some(d => d.file === f), `${f}: 對照到 vX.Y.Z`);
  for (const { file, at } of files) { const v = at.split('.').map(Number), i = v.findIndex((n, k) => n !== now[k]); assert.ok(i < 0 || v[i] < now[i], `${file}: v${at}`); }
});
test('issue 1668: a changed file is found in a document by its path or its name', () => {
  assert.equal(checkedAt('更新日期：2026-12-24（對照到 v0.20.32）。'), '0.20.32'); assert.equal(checkedAt('v0.20.32'), null);
  const text = '`src/flow/tour.js`、`coach/show/player.js`、`rooms.js`';
  assert.deepEqual(named(text, ['src/flow/tour.js', 'src/coach/show/player.js', 'src/flow/rooms.js', 'src/flow/room.js']), ['src/flow/tour.js', 'src/coach/show/player.js', 'src/flow/rooms.js']);
});
