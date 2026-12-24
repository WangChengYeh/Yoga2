// What a coach other than Luna shows with his arms (issue 2099): 阿橘's go round his big head. And no arm or head goes where it should not.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { createAvatarCameraPointSource } from '../src/coach/watch/skeleton.js';
import { createPoseCompare, HOLD_AT } from '../src/coach/watch/pose-compare.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const ORANGE = 'public/coaches/orange.glb', ASPECT = .4 / .35;
const made = new Map(), coach = (path) => made.get(path) || made.set(path, make(path)).get(path); // each coach made ready once for the file (issue 2148)
async function make(path) { const model = await loadCharacter(path), stage = new THREE.Group(); stage.add(model); const pose = prepareStandingCoach(model), source = createAvatarCameraPointSource(model, stage);
  return { model, at(id, t, change = (m) => m) { pose(t, id, change(structuredClone(coachMotionAt(id, t)))); stage.updateMatrixWorld(true); return source().points.map((p) => p && [...p]); } }; }
const seen = (points) => Array.from({ length: 33 }, (_, i) => { const p = points[i] || points[0]; return { x: .5 + p[0] * .35, y: .95 - p[1] * .4, z: 0, visibility: .99 }; });

test('issue 2099: with 阿橘 as the coach, arms like his are right, and arms like Luna\'s, and between; arms that hang are not', async () => {
  const luna = await coach(), orange = await coach(ORANGE);
  const score = (id, person) => { let now = 0; const c = createPoseCompare({ now: () => now }), hers = luna.at(id, 9), his = orange.at(id, 9), like = hers.map((p) => p && [...p]); hers.shown = his; const hanging = hers.map((p) => p && [...p]); for (const [a, ...rest] of [[11, 13, 15], [12, 14, 16]]) rest.forEach((i, n) => { hanging[i] = [hers[a][0] * 1.1, hers[a][1] - .28 * (n + 1), hers[a][2]]; });
    for (const [a, b] of [[11, 13], [13, 15], [12, 14], [14, 16]]) { const way = his[b].map((x, k) => x - his[a][k]), long = Math.hypot(...hers[b].map((x, k) => x - hers[a][k])) / Math.hypot(...way); like[b] = like[a].map((x, k) => x + way[k] * long); } // a person of Luna's build, the arms as his
    for (let i = 0; i < 12; i++) { c.update(seen(person === 'his' ? like : person === 'hers' ? hers : hanging), hers, id, now, ASPECT, now); now += 300; } return c.latest.score; };
  for (const id of ['reach', 'y1-morning-sun']) { assert.ok(score(id, 'his') >= HOLD_AT, `${id}, like 阿橘: ${score(id, 'his').toFixed(0)}`); assert.ok(score(id, 'hers') >= HOLD_AT, `${id}, like Luna`); assert.ok(score(id, 'down') < HOLD_AT - 15, `${id}, arms down: ${score(id, 'down').toFixed(0)}`); }
  assert.match(readFileSync('src/app.js', 'utf8'), /l\.points\.shown=coachSkeletonSource\(\)\.points/);
});
test('issue 2099: into 三角式 her arms go down without a jump: no wrist moves 4 cm in a sixtieth of a second', async () => {
  for (const path of [undefined, 'public/coaches/man.glb']) { const c = await coach(path); let was = null;
    for (const from of [2.8, 35.2]) { was = null; for (let t = from; t < from + .6; t += 1 / 60) { const p = c.at('y1-triangle', t); if (was) for (const i of [15, 16]) { const d = Math.hypot(...p[i].map((x, k) => x - was[i][k])); assert.ok(d < .04, `${path || 'Luna'} ${t.toFixed(2)} s: ${(d * 100).toFixed(1)} cm`); } was = p; } } }
});
test('issue 2099: in 下犬式 every coach\'s head hangs off the mat', async () => {
  for (const path of [undefined, 'public/coaches/man.glb', ORANGE]) { const c = await coach(path); c.at('y1-down-dog', 12); const v = new THREE.Vector3(); let head = Infinity, low = Infinity;
    c.model.traverse((s) => { if (!s.isSkinnedMesh) return; const at = s.skeleton.bones.findIndex((b) => /Head$/.test(b.name)), { position, skinIndex, skinWeight } = s.geometry.attributes;
      for (let i = 0; i < position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === at) w += skinWeight.getComponent(i, k); s.getVertexPosition(i, v).applyMatrix4(s.matrixWorld); low = Math.min(low, v.y); if (w > .8) head = Math.min(head, v.y); } });
    assert.ok(head - low > .025, `${path || 'Luna'}: ${((head - low) * 100).toFixed(1)} cm`); }
});
/** A person of Luna's build in a lesson at t: arms at an angle over level, out to the sides (ahead 0) or straight ahead (1); after five readings standing. his: the coach on the stage. */
function arms(luna, id, up, ahead, his = null, t = 9) {
  let now = 0; const c = createPoseCompare({ now: () => now }), stand = luna.at('y1-mountain', 1), hers = luna.at(id, t), me = hers.map((p) => p && [...p]), a = up * Math.PI / 180; if (his) hers.shown = his.at(id, t);
  for (const [sh, el, wr, way] of [[11, 13, 15, 1], [12, 14, 16, -1]]) { let at = hers[sh]; for (const i of [el, wr]) { at = [at[0] + (ahead ? .02 * way : way * Math.cos(a) * .27), at[1] + Math.sin(a) * .27, at[2] + (ahead ? Math.cos(a) * .27 : 0)]; me[i] = at; } }
  for (let i = 0; i < 5; i++) { c.update(seen(stand), stand, 'y1-mountain', now, ASPECT, now); now += 300; } for (let i = 0; i < 12; i++) { c.update(seen(me), hers, id, now, ASPECT, now); now += 300; } return c.latest;
}
test('issue 2107: arms at the height of the shoulders are not arms overhead, with 阿橘 as the coach too', async () => {
  const luna = await coach(), orange = await coach(ORANGE);
  for (const [id, t] of [['y1-morning-sun', 9], ['y1-warrior-1', 9]]) for (const his of [null, orange]) { const r = arms(luna, id, 15, 0, his, t); assert.ok(r.score < HOLD_AT - 15, `${id}${his ? ', 阿橘' : ''}: ${r.score.toFixed(0)}`); assert.match(r.worst.say, /手抬高一點/); }
});
test('issue 2107: arms held out in front are short in the picture and not overhead: told to go up; straight up is right', async () => {
  const luna = await coach();
  for (const id of ['y1-morning-sun', 'y1-warrior-1']) { for (const up of [10, 25]) { const r = arms(luna, id, up, 1); assert.ok(r.score < HOLD_AT - 15, `${id}, ${up} over level: ${r.score.toFixed(0)}`); assert.match(r.worst.say, /^[左右]手抬高一點$/); assert.match(r.worst.j.cue, /不要伸在前面/); } assert.ok(arms(luna, id, 80, 1).score >= HOLD_AT, `${id}, up`); }
});
test('issue 2107: the ideal skeleton\'s arms are 阿橘\'s when the person\'s are like his, and Luna\'s when they are like hers', async () => {
  const luna = await coach(), orange = await coach(ORANGE), id = 'y1-morning-sun', hers = luna.at(id, 9), his = orange.at(id, 9); hers.shown = his;
  const way = (p, a, b) => Math.atan2(p[b][1] - p[a][1], Math.abs(p[b][0] - p[a][0])), like = hers.map((p) => p && [...p]);
  for (const [a, b] of [[11, 13], [13, 15], [12, 14], [14, 16]]) { const d = his[b].map((x, k) => x - his[a][k]), k = Math.hypot(...hers[b].map((x, i) => x - hers[a][i])) / Math.hypot(...d); like[b] = like[a].map((x, i) => x + d[i] * k); }
  for (const [name, me] of [['his', like], ['hers', hers]]) { let now = 0; const c = createPoseCompare({ now: () => now }); for (let i = 0; i < 8; i++) { c.update(seen(me), hers, id, now, ASPECT, now); now += 300; }
    const mine = Object.fromEntries(seen(me).map((p, i) => [i, [p.x * ASPECT, p.y]])), ideal = Object.fromEntries(Object.entries(c.latest.coach).map(([k, p]) => [k, [p[0] * ASPECT, p[1]]]));
    for (const [a, b] of [[11, 13], [13, 15], [12, 14], [14, 16]]) assert.ok(Math.abs(way(ideal, a, b) - way(mine, a, b)) < .2, `${name} ${a}-${b}: ${way(ideal, a, b).toFixed(2)}, ${way(mine, a, b).toFixed(2)}`); }
});
test('issue 2107: 手後背接觸 done right, by a person whose arms were once read almost half too long: never told to raise the arm that is up', async () => {
  const luna = await coach(), long = (points) => { const p = points.map((q) => q && [...q]); for (const [sh, ...rest] of [[11, 13, 15], [12, 14, 16]]) for (const i of rest) p[i] = p[sh].map((x, k) => x + (points[i][k] - points[sh][k]) * 1.45); return p; };
  let now = 0; const c = createPoseCompare({ now: () => now }), stand = luna.at('y1-mountain', 1); for (let i = 0; i < 5; i++) { c.update(seen(long(stand)), stand, 'y1-mountain', now, ASPECT, now); now += 300; }
  for (const t of [9, 24]) { const hers = luna.at('reach-behind', t), me = hers.map((p, i) => { const q = hers[i < 11 ? i : i % 2 ? i + 1 : i - 1]; return q && [-q[0], q[1], q[2]]; }); for (let i = 0; i < 10; i++) { c.update(seen(me), hers, 'reach-behind', now, ASPECT, now); now += 300; } assert.ok(c.latest.score >= HOLD_AT, `${t} s: ${c.latest.score.toFixed(0)} ${c.latest.worst?.say}`); }
});
test('issue 2107: a person\'s arms halfway between Luna\'s and 阿橘\'s, a little up and down: the ideal skeleton\'s arm keeps one form', async () => {
  const luna = await coach(), orange = await coach(ORANGE), id = 'y1-morning-sun', hers = luna.at(id, 9), his = orange.at(id, 9), plain = hers.map((p) => p && [...p]); hers.shown = his;
  const at = (p, a, b) => Math.atan2(p[b][1] - p[a][1], Math.abs(p[b][0] - p[a][0])), person = (share) => { const me = plain.map((p) => p && [...p]); for (const [a, b, way] of [[11, 13, 1], [13, 15, 1], [12, 14, -1], [14, 16, -1]]) { const v = at(plain, a, b) * (1 - share) + at(his, a, b) * share, l = Math.hypot(plain[b][0] - plain[a][0], plain[b][1] - plain[a][1]); me[b] = [me[a][0] + way * Math.cos(v) * l, me[a][1] + Math.sin(v) * l, 0]; } return me; };
  let now = 0, was = null, jumps = 0; const c = createPoseCompare({ now: () => now });
  for (let i = 0; i < 40; i++) { c.update(seen(person(Math.floor(i / 6) % 2 ? .4 : .6)), hers, id, now, ASPECT, now); now += 300; const e = c.latest.coach[13]; if (i > 3 && was && Math.hypot(e[0] - was[0], e[1] - was[1]) > .04) jumps++; was = [...e]; }
  assert.equal(jumps, 0);
});
