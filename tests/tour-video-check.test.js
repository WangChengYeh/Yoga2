import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, phasesOf } from '../scripts/tour-video-check.mjs';

const tour = (more = {}) => ({ seconds: 100, tour: { walked: 2, of: 2, stopped: null }, music: [{ file: 'music-0.webm', start: -1.2 }], lines: [], ...more });
const quiet = (more = {}) => ({ freezes: [], blacks: [], quiet: [], duration: 100, ...more });
const phases = [{ at: 0, phase: 'map' }, { at: 20, phase: 'show', level: 'beach-1' }, { at: 50, phase: 'lesson', level: 'beach-1' }];

test('tour video check: a good recording has no bugs', () => {
  assert.deepEqual(judge(tour({ lines: [{ text: '一', start: 1, seconds: 2 }, { text: '二', start: 3.05, seconds: 1 }] }), quiet(), phases).bugs, []);
});
test('tour video check (2026-12-19 「影片有沒有bug?」): music placed outside the video, a silent show, two lines at once are bugs', () => {
  const { bugs } = judge(tour({ music: [{ start: 1797672214.022 }], lines: [{ text: '好，走去第 2 關', start: 30, seconds: 3 }, { text: '側彎', start: 31, seconds: 2 }] }), quiet({ quiet: [[25, 45]] }), phases);
  assert.ok(bugs.some(b => /placed at 1797672214/.test(b)), 'the music started before t0 was put past the end');
  assert.ok(bugs.some(b => /show beach-1 is silent 20\.0 s/.test(b)), 'a show without music');
  assert.ok(bugs.some(b => /two lines at once for 2\.00 s/.test(b)), 'lines must wait in turn');
});
test('tour video check: a held pose or the map standing still is noted; only a hang (8 s) or the tour not finished is a bug', () => {
  const r = judge(tour(), quiet({ freezes: [[0, 9], [40, 44], [60, 70], [95, Infinity]], blacks: [[46, 46.5]] }), phases);
  assert.deepEqual(r.bugs, ['the picture stands still 10.0 s at 60.0 s (lesson beach-1)']);
  assert.equal(r.notes.length, 2);
  assert.ok(judge(tour({ tour: { walked: 1, of: 2 } }), quiet(), phases).bugs[0].startsWith('the tour did not walk'));
  assert.deepEqual(judge(tour({ tour: null, try: true }), quiet(), phases).bugs, [], 'a try (--minutes) stops early by design');
});
test('tour video check: an older recording\'s phases come from tour.log', () => {
  assert.deepEqual(phasesOf({}, '2026-12-19T09:24:25.493Z at 49s show house-1\n2026-12-19T09:25:45.540Z at 129s map \n'), [{ at: 49, phase: 'show', level: 'house-1' }, { at: 129, phase: 'map', level: null }]);
});
