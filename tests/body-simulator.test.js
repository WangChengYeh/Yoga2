// 身體模擬器 (#1498, the person, 2026-12-21: 「模擬身體的重量，每個姿勢身體的每個部位承受多少重量」「還要把肌肉的部分找出來，
// 把施力的強度估計出來」「體重是input to simulator」): real poses, checked against what bodies do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach, BODY_MASS as RIG_MASS } from '../src/coach/lesson/rig.js';
import { BODY_MASS, skinLow } from '../src/coach/body/mass.js';
import { simulate, centres, GRIP, byAngle, STRENGTH } from '../src/coach/body/simulator.js';
import { floorUnder } from './helpers/gravity.js';
import { C5S } from './helpers/luna-c5s.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const model = await loadCharacter(), pose = prepareStandingCoach(model);
const floor = floorUnder(model); // as the gravity check (#1496)
const at = (b) => { const p = position(model, b); return [p.x, p.y, p.z]; };
const boneOf = (n) => { let o; model.traverse((x) => { if (x.isBone && x.name.endsWith(n)) o = x; }); return o; };
at.skin = (n) => skinLow(boneOf(n));   // each part on its skin, as the app's effort.js (#1648)
const sim = (id, t, weightKg = 55) => { pose(t, id, ALL_LESSONS[id].motion(t)); return simulate(at, { floor, weightKg }); };
const on = (r, re) => r.contacts.filter((c) => re.test(c.bone)).reduce((s, c) => s + c.percent, 0);

test('issue 1498: one table of her weight and what touches the floor (rig, gravity check, simulator)', () => {
  assert.deepEqual(RIG_MASS, BODY_MASS); // the same module (loaded once with its ?v= stamp, once without)
  const gravity = readFileSync(new URL('./helpers/gravity.js', import.meta.url), 'utf8');
  assert.match(gravity, /from '..\/..\/src\/coach\/body\/mass\.js'/);
  assert.doesNotMatch(gravity, /const CONTACT\s*=/);
  assert.doesNotMatch(readFileSync(new URL('../src/coach/lesson/rig.js', import.meta.url), 'utf8'), /BODY_MASS = Object\.freeze/);
});

test('issue 1498: what each part carries, as bodies do', () => {
  let r = sim('y1-mountain', 10);
  assert.ok(Math.abs(on(r, /^Left/) - 50) < 10, `mountain: feet about even (${on(r, /^Left/).toFixed(0)} %)`);
  // Her arms a little out from her sides at 10 s: the shoulders hold them (about 20 %); legs and trunk rest on the bones.
  assert.ok(r.joints.filter((j) => !/[肩肘腕]/.test(j.joint)).every((j) => j.level === '輕') && r.joints.every((j) => j.level !== '重'), `mountain: legs and trunk light, nothing hard (${r.muscles.map((m) => m.joint + m.percent.toFixed(0)).join(' ')})`);
  r = sim('y1-down-dog', 38); const hands = on(r, /Hand/);
  assert.ok(hands > 30 && hands < 55, `down-dog: hands carry 30–55 % (${hands.toFixed(0)})`);
  r = sim('y1-warrior-2', 15); const feet = [on(r, /^Left/), on(r, /^Right/)];
  assert.ok(Math.min(...feet) > 25, `warrior-2: the back foot carries its share (${feet.map((f) => f.toFixed(0))})`);
  assert.ok(r.muscles.slice(0, 2).some((m) => m.muscle === '股四頭肌' && m.joint === '右膝'), `warrior-2: the bent front knee's quadriceps and the inner thighs work most (${r.muscles.slice(0, 3).map((m) => m.joint + m.muscle)})`);
  // Issue 2060: the front foot is pressed all along the sole, not at the heel alone: no muscle has to hold it up.
  assert.ok(r.muscles.every((m) => m.muscle !== '脛前肌' || m.percent < 20) && r.contacts.find((c) => c.bone === 'RightToeBase')?.percent > 10, 'warrior-2: the shin\'s muscle rests, the ball of the foot carries');
  r = sim('y1-cobra', 47);
  assert.ok(on(r, /Hand/) < 50 && on(r, /Hips/) > 25, `cobra: she lies on her pelvis, the hands help (${on(r, /Hand/).toFixed(0)} / ${on(r, /Hips/).toFixed(0)})`);
  r = sim('y1-child', 48);
  assert.ok(on(r, /Hand/) < 10 && r.joints.every((j) => j.percent < 40), 'child: resting, not held up by the arms');
  r = sim('y1-tree', 26);
  assert.ok(on(r, /^Right/) > 95, 'tree: all on the standing foot');
});

test('issue 1498: weight is the input: twice the weight, twice the force, the same effort', () => {
  const a = sim('y1-warrior-2', 15, 50), b = sim('y1-warrior-2', 15, 100);
  for (let i = 0; i < a.joints.length; i++) {
    assert.ok(Math.abs(b.joints[i].nm - 2 * a.joints[i].nm) < .01 * (1 + a.joints[i].nm), a.joints[i].joint);
    assert.ok(Math.abs(b.joints[i].percent - a.joints[i].percent) < .1, a.joints[i].joint);
  }
  assert.ok(Math.abs(b.contacts[0].kg - 2 * a.contacts[0].kg) < .05);
});

// Every lesson, all through: the pushes carry her weight, balance it and stay within the mat's grip. Moments a muscle cannot
// hold (over 100 %) are listed: today only the getting-up from the floor, where she rests on her fingertips (#1498 finding).
test('issue 1498: every lesson, all through, the floor carries her and only known moments are over her strength', () => {
  const bad = [], over = new Set();
  // Every 3 s and each lesson's last second (getting up), to stay within the quick check's 5 s.
  for (const l of Object.values(ALL_LESSONS)) for (const t of [...Array(Math.floor(l.duration / 3) + 1).keys()].map((k) => k * 3).concat(Math.floor(l.duration) - 3)) {
    const r = sim(l.id, t);
    if (Math.abs(r.carried - 1) > .02) bad.push(`${l.id} ${t}s carried ${r.carried.toFixed(2)}`);
    if (r.unbalanced > .025) bad.push(`${l.id} ${t}s weight ${(r.unbalanced * 100).toFixed(1)} cm off`);
    for (const c of r.contacts) if (c.grip > GRIP + 1e-6) bad.push(`${l.id} ${t}s ${c.name} grip ${c.grip.toFixed(2)}`);
    if (r.muscles[0]?.percent > 100) over.add(l.id);
  }
  assert.deepEqual(bad, []);
  // 貓牛式's getting-up no longer goes over since a deep fold rounds the back and hangs (#1733).
  assert.deepEqual([...over].sort(), []);
});

// #1498 「大腿、手臂出力？膝蓋受力？」: what presses on each joint, against what is measured in people (single-leg stance: the
// hip about 2.5–3 times the body's weight; squats and lunges: the knee 2–3 times; standing on both: under one).
test('issue 1498: what presses on the knees and hips, as measured in people', () => {
  const j = (r, n) => r.joints.find((x) => x.joint === n);
  let r = sim('y1-mountain', 10);
  assert.ok(j(r, '左膝').times < .8 && j(r, '右膝').times < .8, `mountain: knees under her weight (${j(r, '左膝').times.toFixed(1)})`);
  r = sim('y1-tree', 26);
  assert.ok(j(r, '右髖').times > 2.2 && j(r, '右髖').times < 3.5, `tree: the standing hip 2.2–3.5 × (${j(r, '右髖').times.toFixed(1)})`);
  r = sim('y1-squat', 10);
  assert.ok(j(r, '左膝').times > 1.5 && j(r, '左膝').times < 4, `squat: knees 1.5–4 × (${j(r, '左膝').times.toFixed(1)})`);
  r = sim('y1-warrior-2', 15);
  assert.ok(j(r, '右膝').times > 2 && j(r, '右膝').times > 2 * j(r, '左膝').times, 'warrior-2: the bent front knee carries most');
  const a = sim('y1-squat', 10, 50), b = sim('y1-squat', 10, 100);
  assert.ok(Math.abs(j(b, '左膝').kg - 2 * j(a, '左膝').kg) < .5, 'twice the weight, twice the load');
});

// #1498 「跟訓練中的文字有沒有match?」: which muscles hold a pose, by the body's own axes (bent forward, the hips' extensors hold
// her, not their flexors): the lesson's 主要訓練 where the simulator can see it.
test('issue 1498: the hardest-working muscles match the lessons\' 主要訓練 where weight holds the pose', () => {
  const top = (id, t) => [...new Set(sim(id, t).muscles.map((m) => m.muscle))].slice(0, 4); // the four groups working hardest (left and right are one)
  assert.deepEqual(['腿後肌群', '臀大肌', '豎脊肌'].filter((m) => top('y1-fold', 12).includes(m)), ['腿後肌群', '臀大肌', '豎脊肌'], 'fold: 腿後肌群、下背');
  assert.ok(['臀大肌', '股四頭肌', '豎脊肌'].every((m) => top('y1-squat', 10).includes(m)), `squat: 股四頭肌、臀肌、核心 (${top('y1-squat', 10)})`);
  assert.ok(!top('y1-squat', 10).includes('髂腰肌') && !top('y1-fold', 12).includes('髂腰肌'), 'bent forward the hip flexors do not hold her');
  assert.equal(top('y1-tree', 26)[0], '臀中肌', 'tree: 臀中肌');
  assert.ok(top('y1-triangle', 39).includes('腹斜肌'), 'triangle: 側腰');
});

// #1498 「研究是不是還缺什麼模擬」「肌肉的力量模型？」 → A + B + E (the person's choice): what a muscle gives by its joint's angle,
// the muscles pulled long (伸展), the obliques holding a twist.
test('issue 1498 A: a muscle gives less far from its best length (knee extensors best about 65° bent)', () => {
  const a = { knee: [0, 65], hipFlex: [0, 0] };
  assert.ok(byAngle('股四頭肌', a, 0) < .7 && byAngle('股四頭肌', a, 1) === 1, 'straight knee: about 0.6 of its most');
  assert.equal(byAngle('腹直肌', a, 0), 1, 'not known: its most');
  const r = sim('y1-warrior-2', 15), k = r.joints.find((j) => j.joint === '右膝');
  assert.ok(k.percent > 100 * k.nm / (STRENGTH.股四頭肌 * 55) - 1e-9, 'warrior-2 front knee: measured against its strength at that angle');
});
test('issue 1498 B: 伸展 — the muscles a pose pulls long', () => {
  const st = (id, t) => Object.fromEntries(sim(id, t).stretched.map((x) => [x.side + x.muscle, x.percent]));
  assert.ok(st('y1-fold', 12)['左腿後肌群'] >= 90, 'fold: hamstrings');
  const dd = st('y1-down-dog', 34); assert.ok(dd['左腿後肌群'] >= 90 && dd['左小腿後側'] >= 90 && dd['左背闊肌'] >= 50, 'down-dog: hamstrings, calves, lats');
  assert.ok(Object.keys(st('y1-warrior-1', 15)).some((k) => k.endsWith('髂腰肌')), 'warrior-1: the back hip\'s flexors');
  assert.ok(st('y1-triangle', 39)['左腿後肌群'] >= 60 && st('y1-triangle', 39)['左內收肌'] >= 60, 'triangle: the front leg\'s hamstrings and inner thigh');
  assert.ok(Object.values(st('y1-mountain', 1)).every((p) => p < 30), 'mountain, arms down: nothing pulled long');
});
test('issue 1498 E: holding a twist, the obliques; the thigh resting on the calf, not the knee\'s muscles', () => {
  const tw = sim('y1-twist', 10).joints.find((j) => j.joint === '轉身');
  assert.ok(tw && tw.muscle === '腹斜肌' && tw.percent > 15, `twist: the obliques hold it (${tw?.percent.toFixed(0)})`);
  assert.ok(!sim('y1-mountain', 1).joints.some((j) => j.joint === '轉身'), 'facing ahead: no twist');
  assert.ok(sim('y1-child', 48).joints.filter((j) => j.joint.endsWith('膝')).every((j) => j.percent < 40), 'child: knees folded, thighs on calves');
});

// #1498 「有研究正確的姿勢，施力，跟我們的simulator 是否對齊」: against what is measured in people holding these poses.
const pull = (r, joint, muscle) => r.joints.find((j) => j.joint === joint && j.muscle === muscle)?.percent || 0;
test('issue 1498: the turning forces are those measured in people: tree and warrior-2 (Wang et al. 2013, PMC3557154)', () => {
  const nm = (r, joint, muscle) => r.joints.find((j) => j.joint === joint && j.muscle === muscle).nm / 55;
  // Tree: the standing hip's abductors 12 % over walking's .87 N·m/kg; warrior-2: both hips' adductors about 4 × walking's .08.
  const tree = nm(sim('y1-tree', 26), '右髖', '臀中肌'); assert.ok(tree > .8 && tree < 1.15, `tree: ${tree.toFixed(2)} N·m/kg`);
  const w = sim('y1-warrior-2', 19.5); { const v = nm(w, '左髖', '內收肌'); assert.ok(v > .2 && v < .65, `warrior-2, back hip: ${v.toFixed(2)} N·m/kg`); } // hers is a longer stance than theirs
  // They measured the front hip about the pelvis; the leg is turned out, so about the thigh the same turning force is the hip's extensors'.
  { const v = nm(w, '右髖', '臀大肌'); assert.ok(v > .2 && v < .65, `warrior-2, front hip: ${v.toFixed(2)} N·m/kg`); }
});
test('issue 1498: her parts weigh what the floor carries: all of her', () => {
  pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0));
  assert.ok(Math.abs(centres(at).reduce((s, c) => s + c.share, 0) - 1) < 1e-9);
});
test('issue 1498: a knee or elbow pushed sideways, or a straight elbow, is held by the joint, not by its muscles', () => {
  let r = sim('y1-tree', 26); // standing on one leg pushes the knee sideways: muscles take 11–14 % of that (Lloyd and Buchanan)
  assert.ok(pull(r, '右膝', '腿後肌群') < 25 && pull(r, '右膝', '股四頭肌') < 25, 'tree: the standing knee');
  r = sim('y1-triangle', 19.5); assert.equal(pull(r, '右膝', '股四頭肌'), 0); assert.ok(pull(r, '右膝', '腿後肌群') > 10, 'triangle: over a straight front knee, its hamstrings');
  for (const [id, t] of [['y1-warrior-2', 19.5], ['y1-mountain', 22], ['y1-down-dog', 41]]) assert.ok(sim(id, t).muscles.every((m) => !m.joint.endsWith('肘')), `${id}: straight arms`);
  assert.ok(pull(sim('y1-fold', 12), '左膝', '腿後肌群') > 40, 'fold: the hamstrings still hold her');
});
test('issue 1498: a hip pushed two ways has two muscle groups at work, each with its own part', () => {
  let r = sim('y1-warrior-1', 11); assert.ok(pull(r, '右髖', '臀大肌') > 10 && pull(r, '右髖', '臀中肌') > 10, 'warrior-1: the front hip, back and side');
  r = sim('y1-tree', 26); assert.ok(pull(r, '左髖', '髂腰肌') > 10 && pull(r, '左髖', '臀中肌') < 30, 'tree: the lifted thigh is held up as well as out');
});
test('issue 1498: bending sideways, the side pulled long holds her', () => {
  const right = sim('side', 10), left = sim('side', 38);
  assert.ok(pull(right, '左腰', '腹斜肌') > 15 && !pull(right, '右腰', '腹斜肌') && !pull(right, '腰', '腹斜肌'), 'to her right: her left side');
  assert.ok(pull(left, '右腰', '腹斜肌') > 15 && !pull(left, '左腰', '腹斜肌'), 'to her left: her right side');
});
test('issue 1498: the back holds a half fold and a back bend, and rests hanging all the way down', () => {
  assert.ok(pull(sim('y1-fold', 21), '腰', '豎脊肌') > 30, 'fold, the hands on the shins');
  assert.ok(pull(sim('y1-deep-fold', 21.5), '腰', '豎脊肌') < 10, 'deep fold: the tissues carry her (flexion–relaxation)');
  // Issue 2060: fingertips beside the feet only rest there: the picture shows the back of the legs, not the forearms.
  for (const id of ['y1-fold-flex', 'y1-evening', 'y1-deep-fold']) { const r = sim(id, id === 'y1-deep-fold' ? 21.5 : 25); assert.ok(on(r, /Hand/) < 5, `${id}: the hands carry ${on(r, /Hand/).toFixed(0)} %`); assert.ok(/腿後肌群|臀大肌/.test(r.muscles[0].muscle) && r.muscles.every((m) => !/前臂/.test(m.muscle) || m.percent < 10), `${id}: ${r.muscles.slice(0, 3).map((m) => m.joint + m.muscle + m.percent.toFixed(0))}`); }
  const cobra = sim('y1-cobra', 47); assert.equal(cobra.muscles[0].muscle, '豎脊肌', 'cobra: her back works most'); assert.ok(cobra.muscles[0].percent < 42);
  const cow = sim('y1-cat-cow', 27.5); assert.ok(pull(cow, '腰', '豎脊肌') > 5 && pull(cow, '腰', '豎脊肌') < 20 && !pull(cow, '腰', '腹直肌'), 'cow: the back, lightly');
});
test('issue 1498: of the ways to share her weight the least one is found: warrior-1 is the same on both sides', () => {
  const list = (t, swap) => Object.fromEntries(sim('y1-warrior-1', t).muscles.filter((m) => m.percent > 6).map((m) => [swap ? m.joint.replace(/[左右]/, (c) => (c === '左' ? '右' : '左')) + m.muscle : m.joint + m.muscle, m.percent]));
  const a = list(11), b = list(29, true); assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort());
  for (const k of Object.keys(a)) assert.ok(Math.abs(a[k] - b[k]) < 3, `${k}: ${a[k].toFixed(0)} and ${b[k].toFixed(0)}`);
});
// The low one, first shown for beginners: her legs are the counterweight, so the hands press less than in the high one, and what holds them up is behind the hip.
test('issue 2692: the low 眼鏡蛇式 lies on her pelvis, the hands lightly; behind the hip works, not beside it', () => {
  const low = sim('y1-cobra', 32), side = low.muscles.find((m) => m.muscle === '臀中肌');
  assert.ok(on(low, /Hips/) > 50 && on(low, /Hand/) < 30, `${on(low, /Hips/).toFixed(0)} / ${on(low, /Hand/).toFixed(0)}`);
  assert.ok(!side || side.percent < 5, `臀中肌 ${side?.percent.toFixed(0)} %`); assert.ok(low.muscles.slice(0, 5).some((m) => m.muscle === '臀大肌') && low.muscles.slice(0, C5S ? 5 : 3).some((m) => m.muscle === '豎脊肌'), low.muscles.slice(0, 5).map((m) => m.joint + m.muscle + m.percent.toFixed(0)).join(' '));
});
