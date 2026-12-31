import test from 'node:test';
import assert from 'node:assert/strict';
import { drawInCorners } from './inset.mjs';

test('issue 2980: J3b contracts relative to speech and never accumulates or edits the original two channels', () => {
  const mesh = { morphTargetDictionary: { mouthOpen: 0, mouthClosed: 1, viseme_oh: 2, viseme_ou: 3, mouthNarrow: 4 } };
  const coach = { traverse: f => { f({}); f(mesh); } };
  for (const [o, c, oh, ou, expected] of [[0,1,0,0,0],[.45,.6875,0,0,.819],[.6,.65,0,0,.96],[0,0,0,0,.95],[.6,.65,1,0,0],[.6,.65,0,1,0],[0,1,0,0,0]]) {
    mesh.morphTargetInfluences = [o,c,oh,ou,1];
    drawInCorners(coach);
    drawInCorners(coach);
    assert.deepEqual(mesh.morphTargetInfluences.slice(0,4),[o,c,oh,ou]);
    assert.ok(Math.abs(mesh.morphTargetInfluences[4]-expected)<1e-6);
  }
});
