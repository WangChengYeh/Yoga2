// __NAME__: the place itself, where the show plays and the yoga lesson follows on the mat at 0, 0.
import { place } from '../show-kit/place.js?v=0.0.0';

export default {
  id: '__ID__', name: '__NAME__',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: '__ID__' });
    p.air(0xf4f8ff, 0x9c9384, .7); p.sun(0xfff1dc, 1.3, [3, 8, 5]);
    p.floor(0xd9cdb4, 14);
    p.floor(0xe9dfca, 3.2).position.y = .004;                                      // the round where she stands
    p.box(0xcfe3e6, [16, 5, .3], [0, 2.5, -5]);                                    // the wall behind her
    p.sign('__NAME__', [3.6, .9], [0, 3.5, -4.82]);
    for (const x of [-4.6, 4.6]) { p.post(0xf6efe0, .22, 4.2, [x, 2.1, -3.6]); p.ball(0xf2c14e, .34, [x, 4.4, -3.6]); }
    for (const x of [-3, 3]) { p.post(0xb5763f, .3, .5, [x, .25, -3]); p.ball(0x5f9a5a, .55, [x, .95, -3]); }   // potted bushes
    return p.done({ sky: 0xdfeef2 });
  },
};
