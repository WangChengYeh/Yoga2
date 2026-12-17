// 瞭望鐵塔's show, 30 seconds (issue 918): up in the glass lift, then round the deck: the town, the sea, the mountains.
import { story, at } from '../show-kit/story.js?v=0.18.25';
import { POSES, AXES } from '../show-kit/poses.js?v=0.18.25';
import { LIFT, DOOR, SCOPE } from '../show-kit/tower-spots.js?v=0.18.25';

const { X, Y, Z } = AXES, { x, z } = LIFT;
const peep = { RightArm: [[Z, 8], [Y, 55]], RightForeArm: [[Y, 27], [Z, -114]], LeftArm: [[Z, -8], [Y, -55]], LeftForeArm: [[Y, -27], [Z, 114]], Spine: [[X, 6]] }; // both hands at the telescope, before her eyes
const far = { ...POSES.stand, RightArm: [[Z, -33], [Y, 29]], RightForeArm: [[Y, 14], [Z, -115]] };  // a hand over her eyes
const there = { LeftArm: [[Z, -75]], RightArm: [[Y, 78], [X, -14]] };
const cabin = { at: [x + 1.15, 1.75, z + 3.7], look: [x + .35, 1.0, z] };
export default story({
  id: 'tower', venue: 'tower', name: '瞭望鐵塔',
  keys: [
    at(0, 'stand', { x: -.5, z: .9, face: 10 }), at(.7, 'wave'), at(1.2, 'wave2'), at(1.7, 'wave'), at(2.2, 'wave2'), at(2.8, 'stand'), at(3.3, 'stand', { face: -90 }),
    at(DOOR.shut[0] - .3, 'stand', { x, z }), at(DOOR.shut[1], 'stand', { face: 15 }), at(7.2, 'stand'), at(7.9, 'cheer'), at(8.8, 'stand'),
    at(9.8, 'stand', { face: 165 }), at(10.6, 'far'), at(13.2, 'far'), at(14, 'stand'), at(LIFT.top + .1, 'stand', { face: 90 }), at(DOOR.open[1], 'stand'),
    at(17.4, 'stand', { x: SCOPE.x, z: SCOPE.z + .46, face: 180 }), at(18, 'peep'), at(20.4, 'peep'), at(20.9, 'stand'),
    at(21.7, 'stand', { x: .9, z: -1, face: 110 }), at(22.3, 'there'), at(23.8, 'there'), at(24.3, 'stand'),
    at(25.2, 'stand', { x: .2, z: -.9, face: 235 }), at(25.8, 'far'), at(27, 'far'),
    at(28, 'stand', { x: 0, z: 0, face: 360 }), at(28.6, 'cheer'), at(29.4, 'cheer'), at(30, 'stand'),
  ],
  poses: { peep, far, there },
  parts: [
    { from: 0, caption: '小鎮最高的鐵塔', say: '這是小鎮最高的鐵塔', camera: { at: [1.1, .7, 5], look: [-.3, 1.5, .4], wide: 46 } },
    { from: 3.1, caption: '坐電梯上去', say: '我們坐電梯上去', camera: { at: [-3.5, 1.7, 4.4], look: 'her' } },
    { from: 6.1, caption: '上樓囉！', camera: cabin },
    { from: 9.2, caption: '房子越來越小了', say: '哇，房子越來越小了', camera: { at: [x + .75, 2.35, z + 3.3], look: [x + .45, .75, z - .9] } },
    { from: 14.6, caption: '瞭望台到了', say: '瞭望台到了', camera: { at: [1.2, 1.9, 4.2], look: 'her' } },
    { from: 17.6, caption: '整個小鎮都看得到', say: '整個小鎮都看得到', camera: { at: [-.5, 2.9, 2.3], look: [.45, .75, -1.6], wide: 46 } },
    { from: 21.2, caption: '那邊是大海', say: '那邊是大海', camera: { at: [-1.9, 2.1, .9], look: [1.5, 1, -1.4], wide: 44 } },
    { from: 24.6, caption: '另一邊是高山', say: '另一邊是高山', camera: { at: [2.5, 2.2, 1.4], look: [-.5, 1, -1.5], wide: 44 } },
    { from: 27.6, caption: '在塔頂做瑜伽吧', say: '在塔頂做瑜伽吧', camera: { at: [.3, 2.5, 4.6], look: [0, .75, -.4] } },
  ],
  music: { mood: 'bright', hits: [[2.4, 'bell'], [6.2, 'bell'], [7.9, 'sparkle'], [9.4, 'whoosh'], [14.7, 'bell'], [17.8, 'sparkle'], [22.2, 'sparkle'], [28.6, 'cheer']] },
});
