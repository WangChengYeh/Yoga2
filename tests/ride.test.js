// Interface 1.8: key ride (the 水上樂園, issue 1222: 「鴨鴨船、滑水道、水上摩托車，教練都可以坐上去，到處玩」). She is carried: a boat,
// a ring down a slide, a jet ski go faster than she walks and up and down without a jump, and her legs take no steps on them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { story, at, fillKeys } from '../src/show-kit/story.js';
import { checkStory } from './helpers/story-check.js';

const show = ride => story({
  id: 'ride-check', venue: 'ride-check', name: '坐上去',
  keys: [at(0, 'stand', { x: 0, z: 0, face: 0 }), at(2, 'stand', { x: 0, z: -9, on: 2, ...(ride ? { ride: true } : {}) }), at(30, 'stand')],
  parts: [{ from: 0, caption: '坐上去', camera: { at: [0, 1.5, 4], look: 'her' } }],
});

test('ride is kept on its own key only, as jump is', () => {
  const [a, b, c] = fillKeys([at(0, 'stand'), at(1, 'stand', { x: 3, ride: true }), at(2, 'stand')]);
  assert.deepEqual([a.ride, b.ride, c.ride], [false, true, false]);
});

test('carried, she may go faster than a walk and up without a jump; on foot she may not', async () => {
  const words = async ride => (await checkStory(show(ride))).join('\n');
  const onFoot = await words(false), carried = await words(true);
  assert.match(onFoot, /faster than she can walk/); assert.match(onFoot, /without jumping/);
  assert.doesNotMatch(carried, /faster than she can walk|without jumping/);
});

test('carried, still not faster than anything she rides', async () => {
  const fast = story({ id: 'x', venue: 'x', name: 'x', keys: [at(0, 'stand'), at(.1, 'stand', { x: 8, ride: true }), at(30, 'stand')], parts: [{ from: 0, camera: { at: [0, 1.5, 4], look: 'her' } }] });
  assert.match((await checkStory(fast)).join('\n'), /faster than anything she rides/);
});

test('carried, her legs take no steps; on foot they do', async () => {
  const THREE = await import('three'), { createShowRig, captureRest } = await import('../src/coach/show/show-rig.js'), { loadCharacter } = await import('./helpers/character.js');
  const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  // How far apart her feet are along the way she goes (z), in the middle of the move.
  const apart = async ride => { const f = (await show(ride).build({ THREE, rig })).frame; let most = 0; for (let t = .4; t <= 1.6; t += .1) { f(t, .5); stage.updateMatrixWorld(true); most = Math.max(most, Math.abs(rig.where('LeftFoot', new THREE.Vector3()).z - rig.where('RightFoot', new THREE.Vector3()).z)); } return most; };
  const walked = await apart(false), carried = await apart(true);
  assert.ok(walked > .2, `on foot she steps (feet ${walked.toFixed(2)} m apart)`);
  assert.ok(carried < .08, `carried, her feet stay side by side (${carried.toFixed(2)} m apart)`);
});
