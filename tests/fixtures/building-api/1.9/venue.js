import * as T from 'three';
import { place } from '../show-kit/place.js?v=0.17.99';

export default {
  id: 'api-example', name: '介面範例',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'api-example' });
    p.air(0xf4f8ff, 0x9c9384, .7); p.sun(0xfff1dc, 1.3, [3, 8, 5], 8); p.lamp(0xffd9a0, 4, [2, 2, -2], 6);
    p.floor(0xd9cdb4, 14); p.floor(0xe9dfca, [4, 3]).position.y = .004;
    p.box(0xcfe3e6, [16, 5, .3], [0, 2.5, -5]); p.sign('介面範例', [3.6, .9], [0, 3.5, -4.82], { color: '#1d5145', ink: '#ffffff', turn: [0, 0, 0], glow: true });
    p.post(0xf6efe0, .22, 4.2, [-4.6, 2.1, -3.6]); p.ball(0xf2c14e, .34, [-4.6, 4.4, -3.6], { roughness: .3 }); p.cone(0x5f9a5a, .5, 1.2, [3, .6, -3], { turn: [0, 0, 10], shadow: false });
    const hoop = p.ring(0xe8604c, .6, .06, [2.4, 1.4, -2.6], { turn: [0, 30, 0] });
    p.many(new p.THREE.SphereGeometry(.08, 8, 6), 0xffffff, p.low ? 6 : 12, i => ({ at: [i * .5 - 3, 3, -4], turn: [0, i * 10, 0], size: 1 + i * .05 }), { shadow: false });
    p.put(p.merge([new T.BoxGeometry(.4, .4, .4), new T.BoxGeometry(.2, .6, .2).translate(0, .5, 0)]), p.paint(0xb5763f, { metalness: .1 }), [-2.6, .2, -2.4]);
    p.group.add(new THREE.Group());
    // 1.9: the richer looks (issue 1235)
    const air = p.sky({ top: 0x2f74c8, horizon: 0xbfe2f2, clouds: 1, evening: 0 }); p.water([3, 2], [3.5, .01, -1], { color: 0x3fc4e8, deep: 0x0b6fa8, foam: 1, speed: 1 });
    p.box(p.texture('tiles', 0x8fd3e8, { second: 0xffffff, repeat: [2, 2] }), [1, .1, 1], [-3, .05, 1]); p.box(p.texture('planks', 0xb5763f), [1, .1, 1], [-1.8, .05, 1]);
    const drops = p.spray({ color: 0xffffff, size: .08 }); p.rounded(0xf2c14e, [1, .4, .6], .15, [1.5, .2, 1.6]); p.tube(0xe8604c, [[-5, 2, -4], [-4, 1, -3], [-3, .2, -2]], .3, { open: true });
    return p.done({ sky: 0xdfeef2, fog: [10, 30], mat: { x: 0, z: 0, heading: 0 }, update(second) { hoop.rotation.y = second * .5; air.evening(second / 30); if (second % 3 < .05) drops.burst([3.5, .1, -1], { count: 20 }); } });
  },
};
