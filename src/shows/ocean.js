// 海洋生物館's show, 30 seconds (2026-12-17): the big tank, the jellyfish, the penguins, the sea lion and its ball.
import { story, at } from '../show-kit/story.js?v=0.19.105';
import { POSES, AXES } from '../show-kit/poses.js?v=0.19.105';
import { SPOTS } from '../show-kit/ocean-spots.js?v=0.19.105';

const { X, Y, Z } = AXES, J = SPOTS.jelly, I = SPOTS.ice;
const wow = { LeftArm: [[Z, -38], [Y, -58]], RightArm: [[Z, 38], [Y, 58]], LeftForeArm: [[X, -118]], RightForeArm: [[X, -118]], Neck: [[X, -8]] };
const look = { ...POSES.stand, RightArm: [[Y, 62], [X, -34]], Neck: [[X, -10]] };
const waddle = s => ({ LeftArm: [[Z, -58]], RightArm: [[Z, 58]], Spine: [[Z, 11 * s]], LeftUpLeg: [[Z, 5]], RightUpLeg: [[Z, -5]], [s > 0 ? 'LeftLeg' : 'RightLeg']: [[X, 16]], Neck: [[Z, -7 * s]] });
export default story({
  id: 'ocean', venue: 'ocean', name: '海洋生物館',
  keys: [
    at(0, 'stand', { x: 0, z: .35, face: 8 }), at(.7, 'wave'), at(1.2, 'wave2'), at(1.7, 'wave'), at(2.2, 'wave2'), at(2.9, 'stand'),
    at(3.9, 'stand', { z: -.5, face: 168 }), at(4.6, 'look'), at(6.2, 'look'), at(6.8, 'wow', { face: 150 }), at(7.8, 'wow'), at(8.4, 'stand'),
    at(10.9, 'stand', { x: J, z: -.2, face: 176 }), at(11.6, 'look'), at(13, 'look'), at(13.6, 'stand', { face: 60 }), at(14.1, 'wow', { face: 25 }), at(14.9, 'wow'),
    at(15.3, 'stand'), at(19, 'stand', { x: I - .3, z: .05, face: 120 }), at(19.5, 'wadL', { face: 200 }), at(19.9, 'wadR'), at(20.3, 'wadL'), at(20.7, 'wadR'), at(21.1, 'wadL'), at(21.5, 'stand', { face: 120 }),
    at(22.3, 'stand', { x: I + .75, z: .15, face: 95 }), at(22.8, 'clapOpen'), at(23.1, 'clap'), at(23.4, 'clapOpen'), at(23.7, 'clap'), at(24.2, 'over'), at(25.3, 'over'), at(25.7, 'cheer', { face: 45 }), at(26.1, 'cheer'),
    at(26.9, 'stand', { face: -90 }), at(29.1, 'stand', { x: 0, z: 0, face: 0 }), at(29.6, 'cheer'), at(30, 'cheer'),
  ],
  poses: { wow, look, wadL: waddle(1), wadR: waddle(-1) },
  parts: [
    { from: 0, caption: '歡迎來到海洋生物館', say: '歡迎來到海洋生物館', camera: { at: [.35, 1.5, 4.7], look: [0, 1.5, -1], wide: 46 } },
    { from: 3.3, caption: '鯨鯊、海龜、魟魚', say: '看，好大的鯨鯊，還有海龜和魟魚', camera: { eyes: true, at: [.9, 1.25, 3.2], look: [.1, 1.72, -2.4], wide: 52 } },
    { from: 8.4, caption: '再過來這邊', camera: { at: [.2, 1.5, 4.4], look: 'her', follow: true } },
    { from: 10.6, caption: '水母會發光', say: '水母會發光，好夢幻', camera: { eyes: true, at: [J + 1.1, 1.5, 3.3], look: [J + .1, 1.45, -1.3], wide: 46 } },
    { from: 15.1, caption: '去看企鵝', camera: { at: [-.2, 1.5, 4.4], look: 'her', follow: true } },
    { from: 18.6, caption: '企鵝這樣走路', say: '企鵝是這樣走路的', camera: { eyes: true, at: [I + .25, 1.35, 3.1], look: [I + .05, .95, -1.2], wide: 46 } },
    { from: 22, caption: '海獅頂球，好厲害！', say: '海獅頂球，好厲害', camera: { at: [I + .9, 1.4, 3.5], look: [I + 1.15, 1.2, -.6], wide: 48 } },
    { from: 26.7, caption: '在海底世界做瑜伽', say: '在海底世界，做瑜伽吧', camera: { at: [.3, 1.5, 4.5], look: 'her' } },
  ],
  music: { mood: 'calm', hits: [[.8, 'sparkle'], [4.4, 'whoosh'], [6.8, 'sparkle'], [11.4, 'sparkle'], [13.9, 'bell'], [19.6, 'pop'], [20.4, 'pop'], [21.2, 'pop'], [23.1, 'clap'], [23.7, 'clap'], [24.3, 'whoosh'], [25.7, 'cheer'], [29.5, 'sparkle']] },
});
