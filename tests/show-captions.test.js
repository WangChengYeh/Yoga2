// Report 700 (the person, 2026-12-16: 「文字跟動作不一致，是Luna」): a show's move caption says who does it, and is
// kept apart from the score line before it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CALLS, KA, KB, HERO, FOE } from '../src/shows/wrestle/timeline.js';

const MOVE = { '金臂勾': 'lariat', '飛身雙腳踢': 'dropkick', '抱摔': 'slam', '後翻摔': 'arch', '飛身壓制': 'splash' };
const does = (keys, pose, t) => keys.some(([at, p]) => p === pose && at >= t - 1 && at <= t + 1.5);

test('report 700: 擂台: each named move is put on the one who does it in the timeline', () => {
  for (const [t, name, by] of CALLS) {
    if (!MOVE[name]) { assert.equal(by, '', `${name}: both`); continue; }
    const [mine, theirs] = by === 'A' ? [KA, KB] : [KB, KA];
    assert.ok(does(mine, MOVE[name], t), `${name} at ${t}: ${by === 'A' ? HERO : FOE} does ${MOVE[name]}`);
    assert.ok(!does(theirs, MOVE[name], t), `${name}: not the other one`);
  }
  assert.equal(CALLS.find(c => c[1] === '飛身壓制')[2], 'A', 'the flying press is Luna\'s');
});
test('report 700: captions name the doer, and the bar keeps the score and the move apart', () => {
  assert.match(readFileSync('src/shows/wrestle.js', 'utf8'), /caption = by \? `\$\{by === 'A' \? HERO : FOE\}：\$\{n\}` : n;/);
  assert.match(readFileSync('src/shows/fighter.js', 'utf8'), /caption = `\$\{by === 'B' \? FOE : HERO\}：\$\{name\}`/);
  assert.match(readFileSync('src/coach/show/player.js', 'utf8'), /\[banner, caption\]\.filter\(Boolean\)\.join\('　｜　'\)/);
});
