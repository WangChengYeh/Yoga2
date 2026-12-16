// __NAME__'s show, 30 seconds (src/show-kit/story.js says what each part means; the poses are in show-kit/poses.js).
import { story, at } from '../show-kit/story.js?v=0.0.0';

export default story({
  id: '__ID__', venue: '__ID__', name: '__NAME__',
  keys: [
    at(0, 'stand', { x: -2.4, z: -1, face: 60 }), at(2.4, 'stand', { x: 0, z: 0, face: 0 }),        // she walks in
    at(3, 'wave'), at(3.5, 'wave2'), at(4, 'wave'), at(4.5, 'wave2'), at(5.2, 'stand'),
    at(6, 'show'), at(8.5, 'show'), at(9.3, 'stand'),
    at(10, 'hipLeft'), at(10.6, 'hipRight'), at(11.2, 'hipLeft'), at(11.8, 'hipRight'), at(12.4, 'clapOpen'), at(12.8, 'clap'), at(13.1, 'clapOpen'), at(13.5, 'clap'),
    at(14.2, 'stand'), at(15.4, 'stand', { x: 1.2, z: .6, face: -40 }), at(16.2, 'point'), at(18, 'point'), at(18.8, 'stand'),
    at(20, 'stand', { x: 0, z: .2, face: 0 }), at(20.5, 'crouch'), at(21.1, 'land', { jump: true }), at(21.6, 'stand'), at(22.1, 'crouch'), at(22.7, 'land', { jump: true }), at(23.2, 'cheer'),
    at(25, 'cheer'), at(26, 'stand'), at(27, 'bow'), at(28, 'bow'), at(29, 'stand'), at(30, 'stand'),
  ],
  parts: [
    { from: 0, caption: '歡迎來到__NAME__', say: '歡迎來到__NAME__', camera: { at: [1.2, 1.6, 5.2], look: 'her' } },
    { from: 5.6, caption: '看看這裡有什麼', say: '來，看看這裡有什麼', camera: { at: [-1.6, 1.5, 4.2], look: [.3, 1.1, 0] } },
    { from: 9.6, caption: '一起動一動', say: '一起動一動', camera: { at: [0, 1.3, 4.4], look: 'her' } },
    { from: 14.6, caption: '那邊更好玩', say: '那邊更好玩', camera: { at: [-2.2, 1.6, 4.4], look: 'her' } },
    { from: 19.6, caption: '跳起來', say: '跳起來', camera: { at: [1.4, 1.1, 4.6], look: 'her' } },
    { from: 25.6, caption: '接下來做瑜伽', say: '接下來，我們做瑜伽', camera: { at: [0, 1.4, 4], look: 'her' } },
  ],
  // What she uses, or what moves beside her. second: the show's clock, so a pause stops it too.
  props({ THREE, group, hand }) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .4 })); ball.castShadow = true; group.add(ball);
    return { update(second) { ball.visible = second > 5.6 && second < 9.4; if (ball.visible) ball.position.copy(hand('left')).y += .2 + .05 * Math.sin(second * 4); } };
  },
  // The sound: a mood, and something at the moments that matter (scripts/building-sound.mjs lists the sounds).
  music: { mood: 'bright', hits: [[3, 'sparkle'], [12.8, 'clap'], [13.5, 'clap'], [21.1, 'thud'], [22.7, 'thud'], [23.2, 'cheer'], [29, 'bell']] },
});
