// The example building of interface 1.8 (tests/building-api.test.js): 1.0's, and she is carried (key ride) 2 m and half a metre up, then
// down again: faster than a walk, up and down without a jump, no steps. NEVER EDIT these four files: they stand for the buildings already made.
import { story, at, SECONDS } from '../show-kit/story.js?v=0.17.99';
import { POSES, AXES, mirror } from '../show-kit/poses.js?v=0.17.99';
import { disposeTree } from '../show-kit/dispose.js?v=0.17.99';

const { X, Y, Z } = AXES, lean = { ...POSES.hold, Spine: [[X, 12], [Y, 4], [Z, 3]] };
export default story({
  id: 'api-example', venue: 'api-example', name: '介面範例',
  poses: { lean, leanToo: mirror(lean) },
  keys: [
    at(0, 'stand', { x: 0, z: 0, face: 0, on: 0 }),
    at(1, 'wave'), at(2, 'wave2'), at(3, 'bow'), at(4, 'point'), at(5, 'show'), at(6, 'cheer'), at(7, 'clapOpen'), at(8, 'clap'), at(9, 'step'), at(10, 'step2'),
    at(11, 'reachDown'), at(12, 'hold'), at(13, 'over'), at(14, 'hipLeft'), at(15, 'hipRight'), at(16, 'twist'), at(17, 'tree'), at(18, 'lean'), at(19, 'leanToo'),
    at(20, 'stand'), at(21.4, 'stand', { x: 1, z: .4, face: 60 }), at(22, 'crouch'), at(22.6, 'land', { x: 1.6, z: .7, on: .4, jump: true }), at(23.2, 'stand'),
    at(23.8, 'crouch'), at(24.2, 'leap', { jump: true }), at(24.6, 'land', { on: 0, jump: true }), at(25.4, 'stand'), at(26.6, 'stand', { x: -1.4, z: .6, face: 0, on: .5, ride: true }), at(28, 'stand', { x: .6, z: .6, on: 0, ride: true }), at(SECONDS, 'stand'),
  ],
  parts: [
    { from: 0, caption: '每一個姿勢', say: '每一個姿勢都還在', camera: { at: [1.2, 1.6, 5.2], look: 'her' } },
    { from: 10, caption: '換一個鏡頭', camera: { at: [-1.2, 1.5, 4.6], look: [0, 1.1, 0], wide: 46 } },
    { from: 20.6, caption: '走路和跳躍', say: '走一走，跳一跳', camera: { at: [.4, 1.5, 4.4], look: 'her', follow: true } },
  ],
  props({ THREE, group, hand, where }) {
    const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e }), own = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 16), gold), hat = new THREE.Mesh(new THREE.ConeGeometry(.12, .2, 12), gold), box = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .2), gold); group.add(ball, hat, box, own);
    return {
      update(second) { ball.position.copy(hand(second < 10 ? 'left' : 'right')); box.position.copy(hand()); hat.position.copy(where('Head')).y += .3; },
      dispose() { disposeTree(own); },
    };
  },
  music: { mood: 'bright', bpm: 110, key: 62, hits: [[1, 'whistle'], [2, 'bell'], [3, 'sparkle'], [4, 'clap'], [5, 'thud'], [6, 'drum'], [7, 'splash'], [8, 'whoosh'], [9, 'pop'], [10, 'cheer']] },
});
