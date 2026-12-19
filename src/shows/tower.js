// 瞭望鐵塔's show, 30 seconds (issue 918): up in the glass lift, then round the deck: the town, the sea, the mountains.
import { story, at } from '../show-kit/story.js?v=0.19.7';
import { POSES, AXES } from '../show-kit/poses.js?v=0.19.7';
import { LIFT, DOOR, SCOPE, POINT } from '../show-kit/tower-spots.js?v=0.19.7';

const { X, Y, Z } = AXES, { x, z } = LIFT;
const peep = { RightArm: [[Z, 8], [Y, 55]], RightForeArm: [[Y, 27], [Z, -114]], LeftArm: [[Z, -8], [Y, -55]], LeftForeArm: [[Y, -27], [Z, 114]], Spine: [[X, 6]] }; // both hands at the telescope, before her eyes
const far = { ...POSES.stand, RightArm: [[Z, -33], [Y, 29]], RightForeArm: [[Y, 14], [Z, -115]] };  // a hand over her eyes
const there = { LeftArm: [[Z, -75]], RightArm: [[Y, 78], [X, -14]] };
const yeah = { LeftArm: [[Z, 62]], RightArm: [[Z, -62]], Neck: [[X, -3]] };
const cabin = { at: [x + 1.15, 1.75, z + 3.7], look: [x + .35, 1.0, z] };
export default { photoAt: POINT.flash + .15, ...story({
  id: 'tower', venue: 'tower', name: '瞭望鐵塔',
  keys: [
    at(0, 'stand', { x: -.5, z: .9, face: 10 }), at(.7, 'wave'), at(1.2, 'wave2'), at(1.7, 'wave'), at(2.2, 'wave2'), at(2.8, 'stand'), at(3.3, 'stand', { face: -90 }),
    at(DOOR.shut[0] - .3, 'stand', { x, z }), at(DOOR.shut[1], 'stand', { face: 15 }), at(7.2, 'stand'), at(7.9, 'cheer'), at(8.8, 'stand'),
    at(9.8, 'stand', { face: 165 }), at(10.6, 'far'), at(13.2, 'far'), at(14, 'stand'), at(LIFT.top + .1, 'stand', { face: 90 }), at(DOOR.open[1], 'stand'),
    at(17.3, 'stand', { x: SCOPE.x, z: SCOPE.z + .46, face: 180 }), at(17.8, 'peep'), at(19.7, 'peep'), at(20.2, 'stand'),
    at(20.8, 'stand', { x: .3, z: -1.1, face: 110 }), at(21.3, 'there'), at(22.5, 'there'), at(23, 'stand', { face: 238 }),
    at(24.8, 'stand', { x: POINT.her[0], z: POINT.her[1] }), at(25.8, 'stand', { face: 405 }), at(26.2, 'yeah'), at(27.2, 'yeah'), at(27.5, 'stand'),
    at(29.4, 'stand', { x: 0, z: 0, face: 365 }), at(30, 'stand', { face: 360 }),
  ],
  poses: { peep, far, there, yeah },
  parts: [
    { from: 0, caption: '小鎮最高的鐵塔', say: '這是小鎮最高的鐵塔', camera: { at: [1.1, .7, 5], look: [-.3, 1.5, .4], wide: 46 } },
    { from: 3.1, caption: '坐電梯上去', say: '我們坐電梯上去', camera: { at: [-3.5, 1.7, 4.4], look: 'her' } },
    { from: 6.1, caption: '上樓囉！', camera: cabin },
    { from: 9.2, caption: '房子越來越小了', say: '哇，房子越來越小了', camera: { eyes: true, at: [x + .75, 2.35, z + 3.3], look: [x + .45, .75, z - .9] } },
    { from: 14.6, caption: '瞭望台到了', say: '瞭望台到了', camera: { at: [1.2, 1.9, 4.2], look: 'her' } },
    { from: 17.3, caption: '整個城市都在眼底', say: '整個城市，都在眼底', camera: { eyes: true, at: [1.3, 4.3, 1.5], look: [-30, -24, -36], wide: 52 } },
    { from: 20.4, caption: '那邊是大海', say: '那邊是大海', camera: { eyes: true, at: [-1.9, 2.1, .9], look: [32, -12, -26], wide: 44 } },
    { from: 22.9, caption: '走到玻璃尖角', say: '站到尖角，拍一張', camera: { at: [.9, 2.5, 2.2], look: 'her', wide: 44 } },
    { from: 24.9, caption: '尖角可以拍照', camera: { at: [-.1, 3.7, .7], look: [-2.15, .35, -2.3], wide: 48 } },
    { from: 27.6, caption: '在塔頂做瑜伽吧', say: '在塔頂做瑜伽吧', camera: { at: [.3, 2.5, 4.6], look: [0, .75, -.4] } },
  ],
  // The camera on its three legs, and its flash.
  props({ THREE, group }) {
    const [cx, cz] = POINT.camera, stand = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x2b3236, roughness: .5 }); stand.position.set(cx, 0, cz); stand.rotation.y = Math.atan2(POINT.her[0] - cx, POINT.her[1] - cz); group.add(stand);
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.24, 6), dark); leg.position.set(Math.sin(a) * .13, .6, Math.cos(a) * .13); leg.rotation.set(-Math.cos(a) * .22, 0, Math.sin(a) * .22); stand.add(leg); }
    const body = new THREE.Mesh(new THREE.BoxGeometry(.2, .14, .09), dark), lens = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .09, 18).rotateX(Math.PI / 2), dark); body.position.set(0, 1.27, 0); lens.position.set(0, 1.27, .08);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(.05, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); flash.position.set(.05, 1.39, .05); stand.add(body, lens, flash);
    return { update(second) { stand.visible = second > LIFT.up; const u = (second - POINT.flash) / .45, on = u >= 0 && u < 1; flash.scale.setScalar(on ? 1 + 5 * Math.sin(Math.PI * u) : 1); flash.material.opacity = on ? .95 : .35; } };
  },
  music: { mood: 'bright', hits: [[2.4, 'bell'], [6.2, 'bell'], [7.9, 'sparkle'], [9.4, 'whoosh'], [14.7, 'bell'], [17.5, 'sparkle'], [21.3, 'sparkle'], [POINT.flash, 'pop'], [26.9, 'cheer']] },
}) };
