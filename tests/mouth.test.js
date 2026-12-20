// The coach's mouth while she speaks (issue 1347: 「需要對嘴、不一定要露牙」).
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMouthMotion, mouthAmount, syllables, SYLLABLES_A_SECOND } from '../src/coach/watch/mouth.js';
import { loadCharacter } from './helpers/character.js';

test('mouth: bounded, shut in silence and at punctuation, one opening a character at the voice pace', () => {
  for (let t = 0; t < 10; t += .01) { const a = mouthAmount(true, t, '大家好，我們開始。'); assert.ok(a >= 0 && a <= 1); assert.equal(mouthAmount(false, t, '大家好'), 0); }
  assert.deepEqual(syllables('好，Yoga').map(s => s.open > 0), [true, false, true]);
  const at = n => (n + .5) / SYLLABLES_A_SECOND;   // the middle of the n-th syllable
  assert.ok(mouthAmount(true, at(0), '好，好') > .3, 'open in the middle of 好');
  assert.ok(mouthAmount(true, (1 + .3) / SYLLABLES_A_SECOND, '好，好') === 0, 'shut at the comma');
  assert.ok(mouthAmount(true, 0, '好') < .01, 'each syllable starts closed');
  assert.ok(mouthAmount(true, 1.3, '') > 0, 'a line with no known words still moves');
});

test('issue 1347: Luna has a mouthOpen target that opens her jaw a little, below the lips only', async () => {
  const model = await loadCharacter(); model.updateMatrixWorld(true);
  const mouth = createMouthMotion(model); assert.equal(mouth.supported, true); assert.equal(mouth.mode, 'blendshape');
  let head; model.traverse(o => { if (o.isMesh && (!head || o.geometry.attributes.position.count > head.geometry.attributes.position.count)) head = o; });   // the head: the finest mesh (the test loads her with no materials)
  assert.ok(head?.morphTargetDictionary?.mouthOpen !== undefined, 'the head carries mouthOpen');
  const delta = head.geometry.morphAttributes.position[head.morphTargetDictionary.mouthOpen], pos = head.geometry.attributes.position;
  let most = 0, highest = -Infinity, moved = 0;
  for (let i = 0; i < delta.count; i++) { const d = Math.hypot(delta.getX(i), delta.getY(i), delta.getZ(i)); if (d > 1e-4) { moved++; most = Math.max(most, d); highest = Math.max(highest, pos.getY(i)); } assert.ok(delta.getY(i) < .001, 'the jaw goes down (under the chin, turned back, it may rise a hair)'); }
  assert.ok(moved > 500, `the jaw moves (${moved} points)`); assert.ok(most > .005 && most < .012, `by 5 to 12 mm (${most})`);
  let nose = -Infinity, noseY = 0; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < .004 && pos.getZ(i) > nose) { nose = pos.getZ(i); noseY = pos.getY(i); }
  assert.ok(highest < noseY - .02, 'nothing at the nose or above moves');
  mouth.setAmount(.5); assert.equal(head.morphTargetInfluences[head.morphTargetDictionary.mouthOpen], .5); assert.equal(mouth.amount, .5);
  mouth.setAmount(NaN); assert.equal(head.morphTargetInfluences[head.morphTargetDictionary.mouthOpen], 0);
});

test('a coach with no mouth target keeps working', () => {
  const mouth = createMouthMotion(new THREE.Group()); assert.equal(mouth.supported, false); assert.doesNotThrow(() => mouth.setAmount(1));
});

// Issue 1347 (desktop release test, 2026-12-20: 13 frames spoken, mouth open 0): the frame loop moved her mouth only when the
// 'voice' part was not paused, and any pause pauses it while her lines still play. Her mouth follows her voice alone.
test('issue 1347: the frame loop moves her mouth whatever is paused', () => {
  const app = readFileSync('src/app.js', 'utf8');
  assert.doesNotMatch(app, /isPaused\('voice'\)\) voicePanel\?\.update/);
  // ... and before the menu's early return (desktop release test on 0.19.61: 49 frames spoken, mouth open 0, the menu open);
  // with the menu open the held picture is drawn again when her mouth moves.
  const update = app.indexOf('voicePanel?.update(now)'), menu = app.indexOf("if (pause.reasons.includes('menu'))");
  assert.ok(update > 0 && update < menu, 'her mouth is updated before the menu branch returns');
  assert.match(app, /voicePanel\?\.update\(now\); if \(\(voicePanel\?\.mouth\?\.amount \?\? 0\) !== was\) picture\.wiped\(\);/);
});
