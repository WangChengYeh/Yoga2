import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { contact, face } from './helpers/knee-contact.js';

test('issue 2949: folded knee distinguishes contact, separation and a crossing without shared vertices', () => {
  const check = (z, tip) => {
    const pts = [[0,0,0],[30,0,0],[0,30,0],[5,5,z],[20,5,z],[5,20,tip]]
      .map(p => new Vector3(...p).multiplyScalar(.001));
    return contact([face([0,1,2],pts,1),face([3,4,5],pts,-1)]);
  };
  const touch = check(0,0);
  assert.ok(touch.gap < 1e-8 && touch.crossings === 0);
  assert.ok(check(4,4).gap > .003);
  assert.equal(check(2,-2).crossings,1);
  assert.equal(contact([]).gap,Infinity);
});
