// Issue 2980 (Luna's mouth). Her lips are a loop of fixed length: the higher her mouth opens, the narrower it gets, talking or singing (the person, 2026-12-31:
// 「你只要守住边长加总守恒就好」). Measured on her own model: the inner lip edge, corner to corner along the upper lip and back along the lower.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMouthMotion, lipLoop, SYLLABLES_A_SECOND } from '../src/coach/watch/mouth.js';
import { createSingingMouth } from '../src/coach/watch/sing-mouth.js';
import { loadCharacter } from './helpers/character.js';

// The lip patch is rows of 101 points across the mouth; row 10 is the upper lip's inner edge, row 11 the lower's. Points 10 to 90 lie
// between the corners: outside them the two rows never part.
const UPPER = 1010, LOWER = 1111, FROM = 10, TO = 90;
async function lips() {
  const model = await loadCharacter(), patch = model.getObjectByName('base_15'), { position } = patch.geometry.attributes, deltas = patch.geometry.morphAttributes.position;
  const at = i => { const p = [position.getX(i), position.getY(i), position.getZ(i)]; deltas.forEach((d, m) => { const w = patch.morphTargetInfluences[m]; if (w) { p[0] += w * d.getX(i); p[1] += w * d.getY(i); p[2] += w * d.getZ(i); } }); return p.map(v => v * 1000); };
  const edge = first => Array.from({ length: TO - FROM + 1 }, (_, i) => at(first + FROM + i));
  const long = points => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1], p[2] - points[i][2]), 0);
  return { model, patch, weight: name => patch.morphTargetInfluences[patch.morphTargetDictionary[name]],
    measure() { const up = edge(UPPER), low = edge(LOWER); return { loop: long(up) + long(low), wide: up.at(-1)[0] - up[0][0], high: Math.max(...up.map((p, i) => p[1] - low[i][1])) }; } };
}

test('issue 2980: lip loop: talking, it stays within 1% of the shut mouth at every frame, and the higher her mouth opens the narrower it is', async () => {
  const { model, patch, weight, measure } = await lips(), mouth = createMouthMotion(model), rest = measure();
  assert.ok(Math.abs(rest.loop - 107.1) < .3 && rest.high < .01, JSON.stringify(rest));
  assert.equal(weight('mouthNarrow'), 0, 'nothing is drawn in while she is silent');
  mouth.setSpeech(false, 0, '', 0);
  for (let frame = 1; frame <= 150; frame++) {
    const t = frame / 60; mouth.setSpeech(true, t, '吸氣，慢慢回正！', t);
    const now = measure(); assert.ok(Math.abs(now.loop - rest.loop) < 1.07, `${t.toFixed(2)} s: ${JSON.stringify(now)}`);
  }
  // One syllable from the lips' first parting to its widest.
  let before = rest;
  for (let part = 1; part <= 5; part++) {
    mouth.setSpeech(true, (1 + part / 10) / SYLLABLES_A_SECOND, '好好', 10 + part);
    mouth.setSpeech(true, (1 + part / 10) / SYLLABLES_A_SECOND, '好好', 10.5 + part);
    const now = measure(); assert.ok(now.high > before.high && now.wide < before.wide + .1, `${JSON.stringify(now)} after ${JSON.stringify(before)}`); before = now;
  }
  assert.ok(before.high > 4.7 && rest.wide - before.wide > 2.8, `at the peak ${JSON.stringify(before)}, shut ${JSON.stringify(rest)}`);
  mouth.setSpeech(true, 1.5 / SYLLABLES_A_SECOND, '好好！', 20); mouth.setSpeech(true, 1.5 / SYLLABLES_A_SECOND, '好好！', 20.5);
  const accent = measure(); assert.ok(accent.high > before.high && accent.wide < before.wide + .5, `an accent is no grin: ${JSON.stringify(accent)}`);
  patch.morphTargetInfluences[patch.morphTargetDictionary.mouthNarrow] = 0;
  assert.ok(measure().loop - rest.loop > 13, 'without it her lips would stretch by an eighth');
});

test('issue 2980: lip loop: singing follows the same rule, every vowel, loud or soft, and a smile with her lips shut', async () => {
  const { model, weight, measure } = await lips(), sing = createSingingMouth(model), rest = measure(), seen = { aa: 0, ee: 0, oh: 0, ou: 0 };
  for (let frame = 0; frame < 360; frame++) {
    const t = frame / 60, loud = frame >= 180;
    sing.update({ t, speaking: true, text: '啊霓我步', lineStart: loud ? 3 : 0, lineEnd: loud ? 6 : 3, energy: loud ? .9 : null });
    const vowel = ['ee', 'oh', 'ou'].find(v => weight(`viseme_${v}`) > 0) || 'aa', now = measure();
    assert.ok(Math.abs(now.loop - rest.loop) < 1.07, `${vowel} at ${t.toFixed(2)} s: ${JSON.stringify(now)}`);
    seen[vowel] = Math.max(seen[vowel], now.high);
  }
  assert.ok(Object.values(seen).every(high => high > 3.5), `each vowel still opens: ${JSON.stringify(seen)}`);
  sing.reset(); assert.ok(Math.abs(measure().loop - rest.loop) < .01);
  sing.update({ t: 9, smile: .48 }); sing.update({ t: 9.2, smile: .48 });
  assert.ok(weight('mouthSmile') === .48 && Math.abs(measure().loop - rest.loop) < 1.07);
});

test('issue 2980: lip loop: a coach without mouthNarrow, and an uploaded one, move as before', async () => {
  const mesh = { morphTargetDictionary: { mouthOpen: 0, mouthClosed: 1 }, morphTargetInfluences: [0, 0] };
  const mouth = createMouthMotion({ userData: { yoga2CoachLook: 'luna-soft-v1' }, traverse: f => f(mesh) });
  mouth.setSpeech(true, .5 / SYLLABLES_A_SECOND, '好', 0); mouth.keepLipLoop();
  assert.equal(mesh.morphTargetInfluences.length, 2); assert.equal(mesh.morphTargetInfluences[0], .45);
  const { model, weight } = await lips(); model.userData.asset = 'uploaded-glb';
  createMouthMotion(model).setSpeech(true, .5 / SYLLABLES_A_SECOND, '好', 0);
  assert.ok(weight('mouthOpen') > .45); assert.equal(weight('mouthNarrow'), 0);
});

test('issue 2980: lip loop: the corners stay in range, the lips only ever part less, and a second pass changes nothing', () => {
  for (let open = 0; open <= 1; open += .1) for (let closed = 0; closed <= 1; closed += .1) for (const vowel of ['viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile']) {
    const was = { mouthOpen: open, mouthClosed: closed, [vowel]: .5 }, now = lipLoop(was), again = lipLoop({ ...was, ...now });
    assert.ok(now.mouthNarrow >= 0 && now.mouthNarrow <= .96 && now.mouthClosed >= closed - 1e-9 && now.mouthClosed <= 1, JSON.stringify({ was, now }));
    assert.ok(Math.abs(again.mouthNarrow - now.mouthNarrow) < 1e-9 && Math.abs(again.mouthClosed - now.mouthClosed) < 1e-9);
  }
  assert.deepEqual(lipLoop({}), { mouthNarrow: 0, mouthClosed: 1 });
});
