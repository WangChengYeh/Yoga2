// 比對的身材：Luna 的 (coach/watch/luna-frame.js): her joints and outermost skin without the picture, moved by the lessons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { createLunaFrame } from '../src/coach/watch/luna-frame.js';
import { NODES, SKIN } from '../src/coach/watch/luna-frame-data.js';
import { LIMBS } from '../src/coach/watch/pose-compare.js';
import { figureOf, frameOf } from '../scripts/luna-frame.mjs';

test('issue 1966: Luna\'s frame is made from the Luna the app has', async () => {
  assert.deepEqual({ nodes: NODES, skin: SKIN }, frameOf(await figureOf('public/models/luna-v2.glb')), 'her model changed: node scripts/luna-frame.mjs');
});
test('issue 1966: in every hold her frame stands, bends and lies as she does: the person is compared with her build whoever teaches', async () => {
  const see = await lessonCamera(), points = createLunaFrame();
  for (const id of Object.keys(ALL_LESSONS)) for (let n = 0; n < ALL_LESSONS[id].holds.length; n++) {
    const t = holdMid(id, n), hers = see(id, { t }).coach, frame = points(id, t).points;
    for (const [a, b] of [...LIMBS, [11, 23], [12, 24]]) { const u = [0, 1, 2].map(k => hers[b][k] - hers[a][k]), v = [0, 1, 2].map(k => frame[b][k] - frame[a][k]);
      const off = Math.acos(Math.min(1, u.reduce((s, x, k) => s + x * v[k], 0) / Math.hypot(...u) / Math.hypot(...v))) * 180 / Math.PI; assert.ok(off < 3, `${id} ${t} ${a}-${b}: ${off.toFixed(1)}`); }
  }
});
