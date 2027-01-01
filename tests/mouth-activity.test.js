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

// Issue 607 (「要嘴巴張很大才看的到？」): a phone gives 2–3 face frames a second; an ordinary speaking mouth swings
// little between them. The bundle now says what was measured.
test('issue 607: an ordinary speaking mouth counts, a still one does not, and the bundle has the numbers', async () => {
  const { createMouthActivity, MOUTH } = await import('../src/coach/watch/mouth-activity.js');
  let t = 0; const mouth = createMouthActivity({ now: () => t });
  for (const v of [.02, .03, .025, .02]) { mouth.add(v, t); t += 400; }
  assert.equal(mouth.talking(t), false, 'a still mouth (jitter of .01) opened the microphone');
  for (const v of [.02, .06, .03, .07]) { mouth.add(v, t); t += 400; }
  assert.equal(mouth.talking(t), true, 'a swing of .04–.05 at 2.5 frames a second is talking');
  const d = mouth.diagnostics;
  assert.equal(d.needs, MOUTH.swing); assert.ok(d.swingMax30s >= .04); assert.ok(Array.isArray(d.jaw) && d.jaw.length >= 2); assert.ok(Number.isFinite(d.swing));
});
test('issue 1842: the camera kept from reading (the AI thinks) says it cannot tell, not that the mouth is still', () => {
  const m = createMouthActivity({ now: () => 0 }); assert.equal(m.unseen(0), true);
  for (let t = 0; t <= 3000; t += 300) m.add(.05, t); assert.equal(m.unseen(3200), false); assert.equal(m.unseen(4600), true);
  m.add(.05, 15000); assert.equal(m.unseen(15100), true, 'one reading says nothing'); m.add(.05, 15300); assert.equal(m.unseen(15400), false);
});

test('issue 2477: sound rule 2: a mouth to go by: a face there for 1.5 s; gone for 3 s there is none, and a blink of the detector is not gone', () => {
  let t = 0; const m = createMouthActivity({ now: () => t }), see = (v, ms, every = 300) => { for (const end = t + ms; t < end;) { t += every; m.add(v, t); } };
  assert.equal(m.seen(), false, 'no camera yet, or no face model'); see(.1, 1200); assert.equal(m.seen(), false); see(.1, 600); assert.equal(m.seen(), true);
  see(null, 900); assert.equal(m.seen(), true, 'a blink'); see(.1, 300); assert.equal(m.seen(), true); see(null, 3300); assert.equal(m.seen(), false, 'turned away, lying down'); see(.1, 1800); assert.equal(m.seen(), true);
  t += 3100; assert.equal(m.seen(), false, 'no reading at all'); m.reset(); assert.equal(m.seen(), false); see(.1, 8000, 2000); assert.equal(m.seen(), true, 'read every 2 s, in a show'); see(null, 4000, 2000); assert.equal(m.seen(), true); see(null, 4000, 2000); assert.equal(m.seen(), false);
});
