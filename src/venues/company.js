// 建築公司 inside: a bright architect's office: a long desk with a model house on it, drawings on the wall, a crane outside the window.
import { place } from '../show-kit/place.js?v=0.20.119';

export default {
  id: 'company', name: '建築公司',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'company' });
    p.air(0xffffff, 0xc9c2b6, 1.3); p.sun(0xfff3e0, 1.4, [3, 6, 5], 5);
    p.floor(0xcaa27a, [160, 160], { roughness: .7 });
    p.box(0xeef2f4, [14, 5, .2], [0, 2.5, -2.6]); for (const s of [-1, 1]) p.box(0xe4eaee, [.2, 5, 14], [s * 4.6, 2.5, 1]);
    // The window with the sky and a yellow crane.
    p.box(0xbfe2f2, [3.2, 1.8, .05], [-2.55, 2.2, -2.47]); p.box(0xffffff, [3.4, .1, .1], [-2.55, 3.15, -2.45]); p.box(0xffffff, [3.4, .1, .1], [-2.55, 1.25, -2.45]);
    p.box(0xf2b632, [.12, 1.5, .04], [-1.75, 2.1, -2.44]); p.box(0xf2b632, [1.8, .1, .04], [-2.25, 2.8, -2.44]); p.box(0x555555, [.02, .6, .02], [-2.95, 2.5, -2.43]);
    // Drawings pinned up: blue sheets with white lines.
    for (const [x, y] of [[1.4, 2.4], [2.6, 2.2], [2.0, 1.4]]) { p.box(0x2f5f9e, [.9, .65, .02], [x, y, -2.47]); for (let k = 0; k < 3; k++) p.box(0xe8f0ff, [.6, .02, .01], [x, y - .18 + k * .18, -2.455]); }
    // The desk, a model house on it, a lamp.
    p.box(0x8a6448, [3.2, .08, 1.1], [0, .78, -1.2]); for (const x of [-1.5, 1.5]) for (const z of [-1.65, -.75]) p.box(0x6b4a34, [.07, .78, .07], [x, .39, z]);
    p.box(0xf4ecdc, [.7, .45, .5], [.3, 1.05, -1.25]); p.cone(0xb5523c, .55, .4, [.3, 1.48, -1.25]); p.box(0x9fc7de, [.16, .14, .01], [.15, 1.05, -.995]); p.box(0x6b4a32, [.14, .25, .01], [.45, .95, -.995]);
    p.post(0x333333, .03, .5, [-1.1, 1.07, -1.4]); p.ball(0xffe7a8, .1, [-1.1, 1.35, -1.3], { emissive: 0xffd27a, emissiveIntensity: .8 });
    p.sign('建築公司', [1.6, .42], [0, 2.8, -2.4], { color: '#2f5f9e', glow: true });
    return p.done({ sky: 0xeef4f8 });
  },
};
