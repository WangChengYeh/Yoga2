// The first two courses hold each move for 4 to 10 s, with the course's own words in between: a correction fits there too
// (the person, 2026-12-23: 「改短」; coach/watch/spoken-cue.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lesson, corrections } from './helpers/lesson-heard.js';

test('issue 1445: 基本課程一 and 二: who is off hears corrections, whole', async t => {
  for (const course of ['基本課程一', '基本課程二']) await t.test(`issue 1445: ${course}`, async t => {
    const h = await lesson(t, { course, steady: true }); h.dispatch({ type: 'play' }); await h.pass(65000); h.end(); const said = corrections(h);
    assert.ok(said.filter(r => r.whole).length >= (course === '基本課程一' ? 1 : 2), h.heard.map(r => `${r.text}${r.whole ? '' : ' (cut)'}`).join(' ')); assert.deepEqual(said.filter(r => !r.whole && !/matched/.test(r.hint)), []);
  });
});
