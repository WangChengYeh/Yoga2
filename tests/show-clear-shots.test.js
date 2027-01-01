// 鏡頭：關卡的表演 (docs/RULES.md 「基本檢查」): the seconds of a show in which something of the place stood before the coach, asked again in every pull request (every show from start to end, every coach:
// tests/slow/show-clear-shots.test.js, after the merge). The net of 沙灘 hid whoever spiked; the sofa of 看房 the two short coaches; the ball of 健身房 is in the coach's own hands and is not in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sightOf } from './helpers/show-sight.js';

for (const [id, who, times] of [['beach', 'man', { upright: [9], side: [9.5, 23] }], ['house', 'da-fei-yu', { upright: [7.5, 8.4], side: [7.5, 8] }], ['workout', 'da-fei-yu', { upright: [23], side: [22.5, 23, 26] }]]) test(`issue 3068: nothing of the place stands before the coach where it did in the show ${id}`, async () => {
  const { default: show } = await import(`../src/shows/${id}.js`), look = await sightOf(`public/coaches/${who}.glb`, show);
  for (const [size, at] of Object.entries(times)) for (const { s, faults } of await look(size, at)) assert.deepEqual(faults, [], `${who}, ${size}, ${s} s`);
});
