// 機器人訓練館 (issue 845): a bright workshop. Robots rest in their docks at the back, egg boxes ride on a belt, a hen looks on.
// The robot that practises and its table are the show's (shows/robots.js): the yoga mat needs the middle of the floor.
import { place } from '../show-kit/place.js?v=0.20.104';

export default {
  id: 'robots', name: '機器人訓練館',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'robots' });
    p.air(0xf7fbff, 0xb9c3c6, .95); p.sun(0xfff4e4, 1.25, [2.5, 7, 5], 6);
    // Not lighter: under the coach's own lights a pale floor is all white and her shadow is gone, so she seems to float.
    p.floor(0x74797c, [160, 160], { roughness: .55 }); p.post(0x8d9192, 1.9, .008, [0, .003, 0], { shadow: false }); p.ring(0x2d9aa8, 1.9, .025, [0, .01, 0], { turn: [90, 0, 0], shadow: false });
    p.box(0xe6eef1, [16, 5.4, .2], [0, 2.7, -3.4]); p.box(0x2d9aa8, [16, .16, .24], [0, .95, -3.38]); p.box(0x22343d, [16, .3, .24], [0, .15, -3.38]);
    for (const s of [-1, 1]) p.box(0xdbe6ea, [.2, 5.4, 12], [s * 5, 2.7, 0]);
    p.sign('機器人訓練館', [2.4, .44], [0, 2.95, -3.27], { color: '#22343d', ink: '#7ff0ea', glow: true });
    // Cogs on the wall; they turn slowly.
    const cogs = [[-1.75, 2.35, .42, 0xf2b84b], [-1.18, 1.95, .27, 0x2d9aa8], [1.85, 2.3, .46, 0xf26b4e]].map(([x, y, r, color], n) => {
      const teeth = Math.round(r * 24), parts = [new THREE.CylinderGeometry(r, r, .08, 28).rotateX(Math.PI / 2)]; for (let i = 0; i < teeth; i++) parts.push(new THREE.BoxGeometry(r * .17, r * .24, .08).translate(0, r * 1.08, 0).rotateZ(i / teeth * Math.PI * 2));
      const cog = p.put(p.merge(parts.map(g => g.toNonIndexed())), color, [x, y, -3.24], { roughness: .5 }); p.post(0xe6eef1, r * .32, .1, [x, y, -3.22], { turn: [90, 0, 0], shadow: false }); return [cog, (n % 2 ? -1 : 1) * .25 / r];
    });
    // Two robots asleep in their docks.
    for (const s of [-1, 1]) {
      const x = s * 2.15, z = -2.75; p.box(0x22343d, [.95, 2.05, .16], [x, 1.03, -3.2]); p.box(0x2d9aa8, [1.05, .1, .75], [x, .05, z]);
      p.post(0x9fb2bd, .13, .6, [x, .4, z]); p.box(0xfafcfd, [.52, .6, .34], [x, 1, z]); p.box(0xfafcfd, [.46, .34, .36], [x, 1.53, z]); p.box(0x22343d, [.38, .2, .02], [x, 1.53, z + .185], { shadow: false });
      for (const e of [-1, 1]) { p.box(0x7ff0ea, [.09, .018, .02], [x + e * .09, 1.52, z + .2], { emissive: 0x49e0d8, shadow: false }); p.post(0x9fb2bd, .05, .62, [x + e * .34, .93, z]); p.ball(0x2d9aa8, .085, [x + e * .34, 1.25, z]); }
    }
    // The belt with egg boxes along the left wall and the hen that laid them.
    p.box(0x39505b, [.7, .12, 5], [-4.1, .7, -.6]); for (const z of [-2.6, -.6, 1.4]) p.box(0x9fb2bd, [.6, .64, .12], [-4.1, .32, z]);
    const boxes = p.many(new THREE.BoxGeometry(.46, .14, .62), 0xb99b74, 4, i => ({ at: [-4.1, .84, -2.6 + i * 1.2] })), eggs = p.many(new THREE.SphereGeometry(.075, 12, 8).scale(1, 1.3, 1), 0xf6e3c5, 24, i => ({ at: [-4.1 + (i % 2 ? .1 : -.1), .94, -2.8 + Math.floor(i / 6) * 1.2 + Math.floor(i % 6 / 2) * .19] }));
    const hen = [3.35, 0, -1.9]; p.post(0xb5763f, .42, .26, [hen[0], .13, hen[2]]); p.post(0xe9c46a, .36, .1, [hen[0], .29, hen[2]]);
    p.ball(0xfffaf0, .3, [hen[0], .52, hen[2]]); p.ball(0xfffaf0, .17, [hen[0] - .16, .84, hen[2] + .12]); p.cone(0xf2a33c, .05, .12, [hen[0] - .26, .83, hen[2] + .24], { turn: [70, -35, 0] });
    for (const [a, b] of [[0, 0], [.05, .02], [-.05, .02]]) p.ball(0xe4453a, .05, [hen[0] - .16 + a, 1.02 - b, hen[2] + .12 + a]); for (const e of [-1, 1]) p.ball(0x1f2426, .022, [hen[0] - .21 + e * .085, .87, hen[2] + .25 + e * .03]);
    return p.done({ sky: 0xe6eef1, update(second) { for (const [cog, speed] of cogs) cog.rotation.z = second * speed; const along = (second * .12) % 1.2; boxes.position.z = eggs.position.z = along - .6; } });
  },
};
