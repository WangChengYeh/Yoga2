// 數字門大作戰 on the town map, by gkmike: a runner track with two number gates — blue + on the left,
// red − on the right — and a little squad of blue figures running at them, red enemies beyond.
import * as THREE from 'three';
import { flat, B, roof, W, D } from './kit.js?v=0.18.83';

export default function gates(paint) {
  const g = new THREE.Group(), k = roof(paint);
  g.add(flat(paint, 0x9db8d8, W, D, 0, .006, 0));                       // the track lot
  k.add(0x4a6fa5, B(3.4, .04, D - .4, 0, .02, -.1));                    // the runway
  for (const x of [-1.15, 0, 1.15]) for (let i = 0; i < 5; i++) k.add(0xffffff, B(.09, .05, .55, x, .045, 2.1 - i * 1.15));
  // Two gates across the track: blue + left, red − right, translucent panels between posts.
  for (const [x, c, plus] of [[-0.95, 0x2e7fe8, true], [0.95, 0xe84a4a, false]]) {
    for (const s of [-1, 1]) k.add(c, B(.14, 2.5, .14, x + s * .8, 1.25, -1.1));
    k.add(c, B(1.75, .16, .16, x, 2.55, -1.1));
    k.add(c, B(.55, .16, .06, x, 1.95, -1.02));                        // the sign bar
    if (plus) k.add(c, B(.16, .55, .06, x, 1.95, -1.02));              // + gets its upright
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.3), paint(c, { transparent: true, opacity: .35, side: THREE.DoubleSide }));
    panel.position.set(x, 1.2, -1.1); g.add(panel);
  }
  // The squad running in (blue) and the enemies waiting beyond the gates (red).
  const figure = (c, x, z, s = 1) => {
    k.add(c, new THREE.CapsuleGeometry(.16 * s, .5 * s, 3, 8).translate(x, .55 * s, z));
    k.add(0xf2c9a0, new THREE.SphereGeometry(.15 * s, 10, 8).translate(x, 1.08 * s, z));
  };
  for (const [x, z] of [[-.5, 1.7], [.1, 1.9], [.6, 1.6], [-.2, 2.35], [.45, 2.3]]) figure(0x2e7fe8, x, z);
  for (const [x, z] of [[-.8, -2.3], [0, -2.55], [.85, -2.3]]) figure(0xe84a4a, x, z, 1.25);
  k.into(g);
  return { group: g, sign: 2.9, top: 3.1, doorZ: D / 2 - .3, doorH: 2 };
}
