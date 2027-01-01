import test from 'node:test';
import assert from 'node:assert/strict';
import { skirtOf } from './helpers/skirt-check.js';
import { danceAt } from '../src/coach/roam/dance/choreo.js';
import { TEMPOS } from '../src/devices/sound-out/dance-time.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

// ChengYeh, 2027-01-01, on 大肥魚 in a dance: 「裙子底下白白的裙邊…腳在動的時候那個裙子就不見了」. In a turn on planted feet the front of her skirt went round with a thigh
// and in behind itself. 腿、腰、裙子、裙邊: every joined pair fits, in every dance and every lesson (docs/DANCE.md; what is measured: helpers/skirt-check.js).
const COACHES = [['大肥魚', 'public/coaches/da-fei-yu.glb', 'da-fei-yu']], MOST = { inLeg: 6, round: 25 /* it hangs a little to a side as her hips tip */, open: 1, spread: 20, long: 2.2 }, FOLD = .6;
const wrong = (r) => [...Object.keys(MOST).filter((k) => r[k] > MOST[k]).map((k) => `${k} ${r[k].toFixed(1)}`), ...(r.fold < FOLD ? [`fold ${r.fold.toFixed(2)}`] : [])];
const danced = (dance) => ({ armAngle: .14, lean: 0, depth: 0, dance });

for (const [name, path, id] of COACHES) {
  test(`issue 3033: ${name}: in every dance the skirt stays whole round the waist, outside the legs, and the lace stays on its hem`, async () => {
    const skirt = await skirtOf(path), bad = []; assert.ok(skirt.hem.length >= 40 && skirt.lace.length > 50, 'her skirt and its lace are found');
    for (const style of Object.keys(TEMPOS)) for (const [seconds, step] of [[24, .4], [100 * 60 / TEMPOS[style].bpm, .5]]) // by itself, and as the songs take it (show-kit/dance-party.js)
      for (let t = 0; t < seconds; t += step) { const w = wrong(skirt.look(danced(danceAt(style, seconds, t, id)))); if (w.length) bad.push(`${style} ${t.toFixed(2)} of ${seconds.toFixed(0)} s: ${w.join(', ')}`); }
    assert.deepEqual(bad.slice(0, 20), []);
  });
  test(`issue 3033: ${name}: in every hold of the lessons too`, async () => {
    const skirt = await skirtOf(path), bad = [];
    for (const lesson of Object.values(ALL_LESSONS)) for (const [from, to] of lesson.holds || []) { const t = (from + to) / 2, r = skirt.look(coachMotionAt(lesson.id, t), t, lesson.id), w = wrong({ ...r, fold: 1, round: 0, inLeg: r.hemInLeg }); if (w.length) bad.push(`${lesson.id} ${t} s: ${w.join(', ')}`); } // head down it hangs the other way, and where it is round the waist says nothing
    assert.deepEqual(bad, []);
  });
}
test('issue 3033: the same check finds the fault in a skirt that the thighs hold', async () => {
  const skirt = await skirtOf('public/coaches/da-fei-yu.glb', { own: true }), d = danceAt('diva', 24, 18.5, 'da-fei-yu'), { left, right } = d.feet;
  const r = skirt.look(danced({ ...d, feet: { left: { ...left, yaw: left.yaw + 2 }, right: { ...right, yaw: right.yaw + 2 } } })); // her feet left behind in a turn, as they were (dance-hips.test.js)
  assert.ok(r.round > 90 && r.fold < .3 && r.inLeg > 50, JSON.stringify(r));
});

test('issue 3038: each of the six lace rows follows all 124 anchors, even before the panels are built', async () => {
  const { stitches } = await skirtOf('public/coaches/da-fei-yu.glb', { own: true });
  assert.equal(stitches.length, 124);
  const anchors = new Set();
  for (const { p, to } of stitches) {
    assert.ok(to, `missing stitch at ${p.i}`);
    anchors.add(to);
    for (const key of ['skinIndex', 'skinWeight']) {
      const lace = p.mesh.geometry.attributes[key], cloth = to.mesh.geometry.attributes[key];
      for (let row = 0; row < 6; row++) for (let slot = 0; slot < 4; slot++)
        assert.equal(lace.getComponent(p.i + row * 124, slot), cloth.getComponent(to.i, slot));
    }
  }
  assert.equal(anchors.size, 124);
});
