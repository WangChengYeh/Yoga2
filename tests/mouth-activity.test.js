// The person, 2026-12-14: 「camera 看到嘴巴在動，才把聲音分析，其它時候都忽略麥克風的聲音，聲音讀進來不處理」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMouthActivity, jawOpenOf, MOUTH } from '../src/coach/watch/mouth-activity.js';

test('a talking jaw counts as talking; a still or absent face does not', () => {
  let t = 0; const m = createMouthActivity({ now: () => t });
  for (; t < 1500; t += 300) m.add(.05);                           // closed and still
  assert.equal(m.talking(), false, 'a still mouth');
  for (const v of [.05, .25, .08, .3]) { m.add(v); t += 300; }       // talking
  assert.equal(m.talking(), true);
  t += MOUTH.holdMs - 400; assert.equal(m.talking(), true, 'a little after (the words come late)');   // last move 300 ms before
  t += 300; assert.equal(m.talking(), false, 'and then not');
  const n = createMouthActivity({ now: () => t });
  for (let k = 0; k < 6; k++, t += 300) n.add(null);                 // no face at all
  assert.equal(n.talking(), false);
});

test('jawOpen is read from the face model\'s blend shapes', () => {
  assert.equal(jawOpenOf({ faceBlendshapes: [{ categories: [{ categoryName: 'eyeBlinkLeft', score: .9 }, { categoryName: 'jawOpen', score: .42 }] }] }), .42);
  assert.equal(jawOpenOf({ faceBlendshapes: [] }), null);
  assert.equal(jawOpenOf(null), null);
});
