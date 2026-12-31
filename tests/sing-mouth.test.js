import test from 'node:test';
import assert from 'node:assert/strict';
import { createSingingMouth, drawInCorners, vowelOf, singSyllables } from '../src/coach/watch/sing-mouth.js';
import nightclubShow from '../src/shows/nightclub.js';

function makeJ3bCoach() {
  const dict = { mouthOpen: 0, mouthClosed: 1, viseme_ee: 2, viseme_oh: 3, viseme_ou: 4, mouthSmile: 5, mouthNarrow: 6 };
  const mesh = { morphTargetDictionary: dict, morphTargetInfluences: [0, 1, 0, 0, 0, 0, 0] };
  const coach = {
    userData: { yoga2CoachLook: 'luna-soft-v1' },
    children: [],
    traverse(fn) { fn(coach); fn(mesh); },
  };
  return { coach, mesh, w: () => mesh.morphTargetInfluences };
}

test('issue 2980: drawInCorners matches ChatGPT J3b inset.mjs contract exactly and never accumulates', () => {
  const { coach, mesh } = makeJ3bCoach();
  for (const [o, c, oh, ou, expected] of [
    [0, 1, 0, 0, 0],
    [.45, .6875, 0, 0, .819],
    [.6, .65, 0, 0, .96],
    [0, 0, 0, 0, .95],
    [.6, .65, 1, 0, 0],
    [.6, .65, 0, 1, 0],
    [0, 1, 0, 0, 0],
  ]) {
    mesh.morphTargetInfluences = [o, c, 0, oh, ou, 0, 1];
    drawInCorners(coach);
    drawInCorners(coach);
    assert.deepEqual([mesh.morphTargetInfluences[0], mesh.morphTargetInfluences[1], mesh.morphTargetInfluences[3], mesh.morphTargetInfluences[4]], [o, c, oh, ou]);
    assert.ok(Math.abs(mesh.morphTargetInfluences[6] - expected) < 1e-6, `expected ${expected}, got ${mesh.morphTargetInfluences[6]}`);
  }
});

test('issue 2980: vowelOf maps Mandarin and English singing tokens across all 4 viseme families', () => {
  assert.equal(vowelOf('啊'), 'aa');
  assert.equal(vowelOf('霓'), 'ee');
  assert.equal(vowelOf('我'), 'oh');
  assert.equal(vowelOf('步'), 'ou');
  assert.equal(vowelOf('dance'), 'aa');
  assert.equal(vowelOf('beat'), 'ee');
  assert.equal(vowelOf('go'), 'oh');
  assert.equal(vowelOf('boom'), 'ou');
  assert.ok(singSyllables('左一步 右一步 心跳碰碰碰！').some(c => c.emphasis));
});

test('issue 2980: createSingingMouth keeps single-vowel exclusivity, J3b safe bounds, and clean reset across Nightclub lyrics', () => {
  const { coach, w } = makeJ3bCoach();
  const sing = createSingingMouth(coach);
  assert.equal(sing.supported, true);
  assert.equal(sing.hasVisemes, true);
  assert.equal(sing.hasNarrow, true);

  const seen = { aa: 0, ee: 0, oh: 0, ou: 0, smile: 0 };
  const lines = [
    [0, 3.5, '左一步 右一步 心跳碰碰碰！'],
    [4, 7.5, 'Hey! Left, right, spin around!'],
    [8, 11.5, 'Boom! Boom! Boom! 全場跳起來！'],
    [12, 15.5, '霓虹開始閃爍 舞台正對著我'],
  ];
  for (let i = 0; i < 600; i++) {
    const t = i / 30;
    const line = lines.find(([a, b]) => t >= a && t < b) || null;
    sing.update({ t, speaking: Boolean(line), text: line?.[2] || '', lineStart: line?.[0] || 0, lineEnd: line?.[1] || 0, energy: line ? .82 : .05, smile: .4 });
    const [open, closed, ee, oh, ou, smile, narrow] = w();
    assert.ok(open >= 0 && open <= .6001, `mouthOpen out of Luna bounds: ${open}`);
    assert.ok(closed >= 0 && closed <= 1, `mouthClosed out of bounds: ${closed}`);
    assert.ok(ee >= 0 && ee <= .6001, `viseme_ee out of J3b bounds: ${ee}`);
    assert.ok(oh >= 0 && oh <= 1, `viseme_oh out of bounds: ${oh}`);
    assert.ok(ou >= 0 && ou <= 1, `viseme_ou out of bounds: ${ou}`);
    assert.ok(smile >= 0 && smile <= .6001, `mouthSmile out of J3b bounds: ${smile}`);
    assert.ok(narrow >= 0 && narrow <= .9601, `mouthNarrow out of bounds: ${narrow}`);
    // Never activate more than one extra viseme/smile channel at the same time.
    const activeExtras = [ee, oh, ou, smile].filter(v => v > 1e-4).length;
    assert.ok(activeExtras <= 1, `multiple J3b channels mixed at t=${t.toFixed(2)}: ee=${ee}, oh=${oh}, ou=${ou}, smile=${smile}`);
    if (ee > .1) seen.ee++;
    else if (oh > .1) seen.oh++;
    else if (ou > .1) seen.ou++;
    else if (open > .1) seen.aa++;
    if (smile > .1) seen.smile++;
  }
  assert.ok(seen.aa > 5 && seen.ee > 5 && seen.oh > 5 && seen.ou > 5 && seen.smile > 5, `expected all vowel families + idle smile: ${JSON.stringify(seen)}`);

  sing.reset();
  assert.deepEqual(w(), [0, 1, 0, 0, 0, 0, 0]);
});

test('issue 2980: createSingingMouth degrades cleanly on current C9 GLB (no visemes or mouthNarrow)', () => {
  const mesh = { morphTargetDictionary: { mouthOpen: 0, mouthClosed: 1 }, morphTargetInfluences: [0, 1] };
  const stage = {
    children: [{ userData: { yoga2CoachLook: 'luna-soft-v1' }, traverse(fn) { fn(this); fn(mesh); } }],
    traverse(fn) { fn(this); this.children[0].traverse(fn); },
  };
  const sing = createSingingMouth(stage);
  assert.equal(sing.supported, true);
  assert.equal(sing.hasVisemes, false);
  assert.equal(sing.hasNarrow, false);
  sing.update({ t: .3, speaking: true, text: '心跳加速 準備好了嗎？', lineStart: 0, lineEnd: 3, smile: .4 });
  sing.update({ t: .45, speaking: true, text: '心跳加速 準備好了嗎？', lineStart: 0, lineEnd: 3, smile: .4 });
  assert.ok(mesh.morphTargetInfluences[0] > 0 && mesh.morphTargetInfluences[0] <= .4501);
  assert.ok(mesh.morphTargetInfluences[1] < 1);
  sing.reset();
  assert.deepEqual(mesh.morphTargetInfluences, [0, 1]);
  assert.ok(nightclubShow.id === 'nightclub');
});
