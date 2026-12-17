// 瞭望鐵塔 (issue 918): an iron tower with a glass lift up its side and a deck with a glass floor. What is seen from it is no
// picture: overTown says how high she is, and flow/overlook.js puts the town itself under her, with its houses, the taxi and the cats.
import { place } from '../show-kit/place.js?v=0.18.26';
import { HIGH, DECK, LIFT, SCOPE, heightAt, doorAt } from '../show-kit/tower-spots.js?v=0.18.26';

const IRON = 0xc8452f, PALE = 0xf3ead8, STEEL = 0xd5dde0, GLASS = { transparent: true, opacity: .16, roughness: .08, depthWrite: false };
// Half the tower's width at a height over the street: wide feet, slim under the deck.
const half = y => .62 + 1.2 * Math.pow(1 - Math.min(1, y / HIGH), 2.2);

export default {
  id: 'tower', name: '瞭望鐵塔',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'tower' }), V = (x, y, z) => new THREE.Vector3(x, y, z);
    p.air(0xeaf5ff, 0xa9b48f, 1); p.sun(0xfff0d8, 1.7, [4, 9, 6], 5);
    // All of it that goes down past her as she goes up: its floor at the street is y = 0 in here, the deck HIGH.
    const tower = new THREE.Group(), into = m => { tower.add(m); return m; }, mid = { x: .25, z: 1.2 }; p.group.add(tower);
    const rod = (a, b, r) => { const way = b.clone().sub(a), long = way.length(); return new THREE.CylinderGeometry(r, r, long, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
    const iron = (rods, color = IRON) => into(p.put(p.merge(rods), color, [0, 0, 0], { roughness: .55, metalness: .25 }));
    const corner = (y, i) => V(mid.x + half(y) * [1, 1, -1, -1][i % 4], y, mid.z + half(y) * [1, -1, -1, 1][i % 4]), levels = [0, 2.6, 4.7, 6.5, 8.1, 9.5, 10.8, 12, HIGH - .2], lattice = [];
    for (let n = 1; n < levels.length; n++) for (let i = 0; i < 4; i++) {
      const a = levels[n - 1], b = levels[n]; lattice.push(rod(corner(a, i), corner(b, i), .085), rod(corner(b, i), corner(b, i + 1), .045));
      if (n > 1) lattice.push(rod(corner(a, i), corner(b, i + 1), .035), rod(corner(a, i + 1), corner(b, i), .035)); // the foot is open, to walk under
    }
    iron(lattice);
    into(p.put(new THREE.CylinderGeometry(3.1, 3.1, .05, 40), 0xd8cdb8, [-.4, -.022, .9], { shadow: false })); // the square at its foot
    // The lift's rails, tied to the tower, and its gate at the street.
    const { x, z, w, h } = LIFT, rails = []; for (const s of [-1, 1]) rails.push(rod(V(x - w / 2 - .06, 0, z + s * .5), V(x - w / 2 - .06, HIGH + h + .5, z + s * .5), .05));
    for (let y = 1.6; y < HIGH + h; y += 1.6) rails.push(rod(V(x - w / 2 - .06, y, z - .5), V(x - w / 2 - .06, y, z + .5), .03)); iron(rails, STEEL);
    // The deck: a glass floor in an iron frame, a railing of glass, four posts with a small roof and the mast.
    const { left, right, back, front } = DECK, wide = right - left, deep = front - back, cx = (left + right) / 2, cz = (back + front) / 2, y = HIGH;
    into(p.box(0xbfe4ee, [wide, .05, deep], [cx, y - .027, cz], { ...GLASS, opacity: .22, shadow: false })).renderOrder = 1;
    const frame = []; for (const gx of [left, cx, right]) frame.push(new THREE.BoxGeometry(.09, .12, deep).translate(gx, y - .07, cz)); for (let i = 0; i <= 4; i++) frame.push(new THREE.BoxGeometry(wide, .12, .09).translate(cx, y - .07, back + deep * i / 4));
    for (let i = 0; i < 4; i++) frame.push(rod(corner(HIGH - 1, i), V([right, right, left, left][i], y - .08, [front, back, back, front][i] * .8), .05)); iron(frame);
    // The railing: in front, where the lesson's camera looks in, only glass; open where the lift comes (its own doors stand there).
    const top = [], sides = [[V(left, 0, back), V(right, 0, back)], [V(right, 0, back), V(right, 0, front)], [V(right, 0, front), V(left, 0, front)], [V(left, 0, front), V(left, 0, z + w / 2)], [V(left, 0, z - w / 2), V(left, 0, back)]];
    for (const [a, b] of sides) {
      const long = a.distanceTo(b), m = a.clone().add(b).multiplyScalar(.5), turn = Math.atan2(-(b.z - a.z), b.x - a.x); const bare = a.z === front && b.z === front; a.y = b.y = y + 1.02; if (!bare) top.push(rod(a, b, .028));
      const pane = into(p.put(new THREE.BoxGeometry(long, .86, .02), 0xd8f1f6, [m.x, y + .52, m.z], { ...GLASS, shadow: false })); pane.rotation.y = turn; pane.renderOrder = 2;
      const n = bare ? 0 : Math.max(1, Math.round(long / 1.25)); if (n) for (let i = 0; i <= n; i++) { const at = a.clone().lerp(b, i / n); top.push(rod(V(at.x, y, at.z), V(at.x, y + 1.02, at.z), .02)); }
    }
    iron(top, STEEL);
    const posts = []; for (const [px, pz] of [[left, back], [right, back], [left, front], [right, front]]) posts.push(rod(V(px, y, pz), V(px, y + 3.5, pz), .055)); iron(posts);
    into(p.put(new THREE.CylinderGeometry(.5, 1, .55, 4).rotateY(Math.PI / 4).scale(wide / 1.25, 1, deep / 1.25), PALE, [cx, y + 3.8, cz], { roughness: .7 }));
    iron([rod(V(cx, y + 4, cz), V(cx, y + 7, cz), .06)]);
    // The telescope at the railing.
    into(p.post(STEEL, .045, 1.28, [SCOPE.x, y + .64, SCOPE.z])); const tube = into(p.post(0x2f6f86, .075, .5, [SCOPE.x, y + SCOPE.y, SCOPE.z], { turn: [-82, 0, 0], metalness: .4 })); into(p.ring(0xe9c46a, .075, .018, [SCOPE.x, y + SCOPE.y + .034, SCOPE.z - .25], {})); void tube;
    // The cabin stays where she is: a floor, a roof, glass round it, doors towards the tower.
    const cabin = new THREE.Group(), of = m => { cabin.add(m); return m; }; p.group.add(cabin);
    of(p.box(0x8f9aa0, [w, .06, w], [x, -.03, z], { metalness: .3 })); of(p.box(STEEL, [w + .06, .1, w + .06], [x, h + .05, z], { metalness: .3 })); of(p.box(0xfff3cf, [w * .5, .02, w * .5], [x, h - .01, z], { emissive: 0xffe7a8, shadow: false }));
    const bars = []; for (const a of [-1, 1]) for (const b of [-1, 1]) bars.push(rod(V(x + a * w / 2, 0, z + b * w / 2), V(x + a * w / 2, h, z + b * w / 2), .028)); of(p.put(p.merge(bars), STEEL, [0, 0, 0], { metalness: .3 }));
    for (const s of [-1, 1]) of(p.box(0xd8f1f6, [w, h, .015], [x, h / 2, z + s * w / 2], { ...GLASS, opacity: .1, shadow: false })).renderOrder = 2;
    of(p.box(0xd8f1f6, [.015, h, w], [x - w / 2, h / 2, z], { ...GLASS, opacity: .1, shadow: false })).renderOrder = 2;
    const doors = [-1, 1].map(s => { const d = of(p.box(0xbfe4ee, [.02, h - .05, w / 2 - .02], [x + w / 2 + .02, h / 2, z + s * w / 4], { ...GLASS, opacity: .3, shadow: false })); d.renderOrder = 2; return [d, s]; });
    let up = HIGH;
    const show = second => { up = heightAt(second); tower.position.y = -up; const open = doorAt(second); for (const [d, s] of doors) d.position.z = z + s * (w / 4 + open * w * .46); };
    show(null); p.group.updateMatrixWorld(true);
    const venue = p.done({ sky: 0xbfe0f2, fog: [70, 260], mat: { x: 0, z: 0, heading: 0 } }), { dispose } = venue;
    return { ...venue, dispose, update({ t = null } = {}) { show(t); },
      /** How high she is over the town's streets now (flow/overlook.js). */
      get overTown() { return up; } };
  },
};
