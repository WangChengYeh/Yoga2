// 夜總會: Art Deco neon dance club on the town map — midnight indigo walls, gold pilasters, glowing equalizer windows, marquee awning, and a rooftop disco ball.
import * as THREE from 'three';
import { box, pane, V, B, rod, roof, W, D } from './kit.js?v=0.20.140';

export default function nightclubBuilding(paint) {
  const g = new THREE.Group(), h = 2.8, z = -.3, w = W - .36, d = D - .56, front = z + d / 2, back = z - d / 2;
  // Midnight-indigo main hall and dark stepped base plinth (center 1.2 m on front stays clear for the door).
  g.add(
    box(paint, 0x1b1433, w, h, d, 0, h / 2, z),
    box(paint, 0x120d22, w + .18, .28, d + .18, 0, .14, z),
  );
  // Glowing neon equalizer glass panes flanking the door on the front facade.
  for (const s of [-1, 1]) {
    g.add(pane(paint, 0x261547, .96, 1.38, s * 1.42, 1.36, front + .014, { emissive: 0x3b1266 }));
    g.add(pane(paint, 0x1e133b, 1.2, 1.05, s * (w / 2 + .012), 1.45, z, { emissive: 0x2a1452 }).rotateY(s * Math.PI / 2));
  }
  const k = roof(paint);
  // Art Deco stepped roof parapet, gold pilasters, and projecting marquee canopy over the entrance.
  k.add(0x281c4a, B(w + .16, .22, d + .16, 0, h + .11, z), B(w - .56, .26, d - .56, 0, h + .35, z));
  // Side neon accents & Art Deco gold ribs so the building shines from 3/4 and side views too.
  k.add(0xd9a84e,
    // Front & corner gold fluted pilasters (clear of the 1.2 m central doorway).
    B(.14, h, .14, -.82, h / 2, front + .03), B(.14, h, .14, .82, h / 2, front + .03),
    B(.16, h + .18, .16, -w / 2, h / 2 + .08, front), B(.16, h + .18, .16, w / 2, h / 2 + .08, front),
    B(.16, h + .18, .16, -w / 2, h / 2 + .08, back), B(.16, h + .18, .16, w / 2, h / 2 + .08, back),
    ...[-1, 1].flatMap(s => [-.85, .85].map(dz => B(.08, h - .25, .1, s * (w / 2 + .02), h / 2, z + dz))),
    // Marquee canopy over the door + disco-ball pedestal on the roof.
    B(1.88, .16, .52, 0, 2.02, front + .22),
    new THREE.CylinderGeometry(.56, .72, .22, 16).translate(0, h + .58, z),
    new THREE.TorusGeometry(.64, .05, 8, 20).rotateX(Math.PI / 2).translate(0, h + .68, z),
  );
  // Magenta neon cornice strips, side equalizer ribs, and marquee edge trim.
  k.add(0xff3ba7,
    B(w + .22, .08, .08, 0, h + .18, front + .08), B(w + .22, .08, .08, 0, h + .18, back - .08),
    B(.08, .08, d + .22, -w / 2 - .08, h + .18, z), B(.08, .08, d + .22, w / 2 + .08, h + .18, z),
    B(1.94, .06, .06, 0, 2.1, front + .48),
    // Front & side equalizer bars (magenta lows).
    ...[-1, 1].flatMap(s => [-.28, 0, .28].map((dx, i) => B(.14, .45 + i * .16, .05, s * 1.42 + dx, .92 + i * .08, front + .03))),
    ...[-1, 1].flatMap(s => [-.32, 0, .32].map((dz, i) => B(.05, .42 + (i % 2) * .28, .15, s * (w / 2 + .03), 1.18, z + dz))),
  );
  // Electric cyan neon roof inner trim, equalizer peaks, side bars, and twin rooftop spotlight beams.
  k.add(0x1ce8ff,
    B(w - .48, .07, .07, 0, h + .48, z + (d - .56) / 2 + .04), B(w - .48, .07, .07, 0, h + .48, z - (d - .56) / 2 - .04),
    B(.07, .07, d - .48, -(w - .56) / 2 - .04, h + .48, z), B(.07, .07, d - .48, (w - .56) / 2 + .04, h + .48, z),
    ...[-1, 1].flatMap(s => [-.28, 0, .28].map((dx, i) => B(.14, .28 + (2 - i) * .12, .05, s * 1.42 + dx, 1.56 + (i === 1 ? .14 : 0), front + .03))),
    ...[-1, 1].flatMap(s => [-.32, 0, .32].map((dz, i) => B(.05, .24 + (2 - i) * .1, .15, s * (w / 2 + .03), 1.66, z + dz))),
    // Twin angled neon light-beam accents framing the disco ball from above.
    rod(V(-1.35, h + .48, z), V(-.65, h + 1.55, z), .045, 6),
    rod(V(1.35, h + .48, z), V(.65, h + 1.55, z), .045, 6),
  );
  // Warm marquee bulbs along the awning and back-wall windows.
  const bulbs = [];
  for (let i = -3; i <= 3; i++) bulbs.push(new THREE.SphereGeometry(.055, 8, 6).translate(i * .26, 1.98, front + .49));
  for (const x of [-1.2, 0, 1.2]) bulbs.push(B(.62, .95, .05, x, 1.45, back - .02));
  k.add(0xffe17d, ...bulbs);
  // Rooftop crown jewel: giant sparkling mirror disco ball with latitude/longitude facet grid & bright glints.
  const ballY = h + 1.38;
  k.add(0xcad8f2, new THREE.IcosahedronGeometry(.74, 1).translate(0, ballY, z));
  k.add(0x2d2454,
    new THREE.TorusGeometry(.745, .022, 6, 16).rotateX(Math.PI / 2).translate(0, ballY, z),
    new THREE.TorusGeometry(.64, .02, 6, 16).rotateX(Math.PI / 2).translate(0, ballY + .38, z),
    new THREE.TorusGeometry(.64, .02, 6, 16).rotateX(Math.PI / 2).translate(0, ballY - .38, z),
    new THREE.TorusGeometry(.745, .02, 6, 16).translate(0, ballY, z),
    new THREE.TorusGeometry(.745, .02, 6, 16).rotateY(Math.PI / 2).translate(0, ballY, z),
  );
  // Sparkling diamond glints studded on the mirror ball.
  const glints = [];
  for (const [a, b] of [[.3, .4], [1.4, -.3], [2.4, .5], [-.7, .2], [-1.9, -.4], [0, .85]]) {
    const r = .76, cy = Math.sin(b) * r, cr = Math.cos(b) * r;
    glints.push(new THREE.OctahedronGeometry(.085, 0).translate(Math.cos(a) * cr, ballY + cy, z + Math.sin(a) * cr));
  }
  k.add(0xffffff, ...glints);
  k.into(g);
  return { group: g, sign: 2.48, top: ballY + 1.05, doorZ: front, doorH: 1.8 };
}
