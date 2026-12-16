import { place } from '../show-kit/place.js?v=0.17.100';

export default {
  id: 'api-example', name: '介面範例',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'api-example' });
    p.air(0xf4f8ff, 0x9c9384, .7); p.sun(0xfff1dc, 1.3, [3, 8, 5], 8); p.floor(0xd9cdb4, 14);
    const gate = p.box(0xb5763f, [1, 2, .2], [2, 1, -3]), lamp = p.ball(0xf2c14e, .2, [-2, 2, -3]);
    // The place changes with what was chosen.
    return p.done({ sky: 0xdfeef2, fog: [10, 30], mat: { x: 0, z: 0, heading: 0 }, update(second, { has, meter, mood, part }) { lamp.position.x = -2 + (mood === 'joy' ? (part || 0) : 0); gate.position.y = has('done') ? 2.4 : 1; lamp.scale.setScalar(1 + meter('one') * .1); } });
  },
};
