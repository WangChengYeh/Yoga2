import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { rig, clips, player } from '../tools/coach-glb/body-lab/joints/rig.mjs';
import { compare, collect } from '../tools/coach-glb/body-lab/joints/check.mjs';

test('issue 2949: missing scans and joint regressions block release', () => {
  const ref = JSON.parse(readFileSync(new URL('../tools/coach-glb/body-lab/joints/reference.json', import.meta.url)));
  assert.deepEqual(compare(ref, ref).errors, []);
  assert.throws(() => collect('missing-joint-results', ref.names), /ENOENT/);
  const next = structuredClone(ref);
  next.stress.Neck[179][0] += 5001;
  next.motion['y1-tree'][ref.names.indexOf('Hips')][3] += 401;
  assert.deepEqual(compare(next, ref).errors.map(e => e.name).sort(), ['Hips', 'Neck']);
  next.names.pop();
  assert.throws(() => compare(next, ref), /Skeleton/);
});

test('issue 2949: tree inseam stays closed and dance patches reset on exit', async () => {
  const { model, meshes: [body] } = await rig();
  const pose = player(model), p = body.geometry.attributes.position, rest = p.clone();
  const play = (id, i) => pose(clips.find(c => c.id === id), i);
  const vertex = i => body.getVertexPosition(i, new Vector3());
  const delta = i => 1000 * new Vector3().fromBufferAttribute(p, i).distanceTo(new Vector3().fromBufferAttribute(rest, i));
  play('y1-tree', 1531);
  assert.ok(vertex(4551).distanceTo(vertex(4552)) < .006);
  play('city-flow', 1159);
  assert.ok(delta(3710) > 10 && delta(3710) < 22);
  play('tropic-sway', 2328);
  for (const i of [10284, 3240]) assert.ok(delta(i) > .5 && delta(i) < 5);
  play('tropic-sway', 480);
  const neck = vertex(7321);
  assert.ok(delta(7321) > 3 && delta(7321) < 6);
  play('y1-tree', 0);
  for (const i of [3710, 10284, 3240, 7321]) assert.equal(delta(i), 0);
  play('tropic-sway', 480);
  assert.ok(vertex(7321).distanceTo(neck) < .000001);
});

test('issue 2949: a runtime-only change can sharpen the hip without changing the GLB hash', async () => {
  const { worseThanNow } = await import('./helpers/luna-now.js');
  const key = 'hip-corner｜right｜y1-down-dog 41 秒';
  const base = { sha256: 'same', places: { [key]: 12 } };
  assert.equal(worseThanNow('same', { [key]: 19 }, base).length, 1);
  assert.deepEqual(worseThanNow('same', { [key]: 14.5 }, base), []);
});

test('issue 3080: every new song and style must have a reference and take part in the gate', () => {
  const base = JSON.parse(readFileSync(new URL('../tools/coach-glb/body-lab/joints/reference.json', import.meta.url)));
  for (const id of ['club', 'dunhuang', 'captain', 'lyrical', 'ice-drop', 'dunhuang-lotus', 'captain-alert', 'ocean-of-stars']) {
    const missing = structuredClone(base);
    delete missing.motion[id];
    assert.throws(() => compare(base, missing), new RegExp('Missing reference ' + id));
    assert.throws(() => compare(missing, base), new RegExp('Missing motion ' + id));
    const changed = structuredClone(base);
    changed.motion[id][base.names.indexOf('RightFoot')][2] += 5001;
    assert.equal(compare(changed, base).errors[0].where[2], id);
  }
  const extra = structuredClone(base);
  extra.motion.unknown = base.motion.club;
  assert.throws(() => compare(base, extra), /Unexpected reference unknown/);
});

test('issue 3081: raised Dunhuang feet keep clearance between the toes and shin', async () => {
  const { model } = await rig(), play = player(model);
  const joint = name => model.getObjectByName(name).getWorldPosition(new Vector3());
  for (const [id, ticks] of [['dunhuang-lotus', [562, 1359, 1583, 1795, 2427]], ['dunhuang', [423, 562, 767, 876]]]) {
    const clip = clips.find(c => c.id === id);
    for (const tick of ticks) {
      play(clip, tick);
      for (const side of ['Left', 'Right']) {
        const ankle = joint(side + 'Foot');
        const angle = joint(side + 'Leg').sub(ankle).angleTo(joint(side + 'ToeBase').sub(ankle));
        // Project-specific visual limit for these frames, not a medical range.
        assert.ok(angle * 180 / Math.PI >= 50, id + ' ' + side + ' frame ' + tick);
      }
    }
  }
});
