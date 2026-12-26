// 瞭望鐵塔 (issue 918): an iron tower with a glass lift up its side and a deck with a glass floor. What is seen from it is no
// picture: overTown says how high she is, and flow/overlook.js puts the town itself under her, with its houses, the taxi and the cats.
import { place } from '../show-kit/place.js?v=0.20.111';
import { HIGH, DECK, LIFT, SCOPE, POINT, TOWN_VIEW, heightAt, doorAt } from '../show-kit/tower-spots.js?v=0.20.111';

const IRON = 0xc8452f, PALE = 0xf3ead8, STEEL = 0xd5dde0, GLASS = { transparent: true, opacity: .16, roughness: .08, depthWrite: false };
// Half the tower's width at a height over the street: wide feet, slim under the deck.
const half = y => .62 + 1.2 * Math.pow(1 - Math.min(1, y / HIGH), 2.2);

export default {
  id: 'tower', name: '瞭望鐵塔',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'tower' }), V = (x, y, z) => new THREE.Vector3(x, y, z);
    p.air(0xeaf5ff, 0xa9b48f, 1); p.sun(0xfff0d8, 1.7, [4, 9, 6], 5).shadow.camera.far = 17; // no shadow of the iron on the town and the sea far below
    // All of it that goes down past her as she goes up: its floor at the street is y = 0 in here, the deck HIGH.
    const tower = new THREE.Group(), into = m => { tower.add(m); return m; }, mid = { x: .25, z: 1.2 }; p.group.add(tower);
    const rod = (a, b, r) => { const way = b.clone().sub(a), long = way.length(); return new THREE.CylinderGeometry(r, r, long, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
    const iron = (rods, color = IRON) => into(p.put(p.merge(rods), color, [0, 0, 0], { roughness: .55, metalness: .25, shadow: false /* it lay over the sea far below */ }));
    const corner = (y, i) => V(mid.x + half(y) * [1, 1, -1, -1][i % 4], y, mid.z + half(y) * [1, -1, -1, 1][i % 4]), levels = [0], lattice = [];
    for (let y = 2.6, up = 2.2; y < HIGH - 1; y += up, up = Math.max(1.35, up * .93)) levels.push(y); levels.push(HIGH - .2);
    for (let n = 1; n < levels.length; n++) for (let i = 0; i < 4; i++) {
      const a = levels[n - 1], b = levels[n]; lattice.push(rod(corner(a, i), corner(b, i), .085), rod(corner(b, i), corner(b, i + 1), .045));
      if (n > 1) lattice.push(rod(corner(a, i), corner(b, i + 1), .035), rod(corner(a, i + 1), corner(b, i), .035)); // the foot is open, to walk under
    }
    iron(lattice);
    into(p.put(new THREE.CylinderGeometry(3.1, 3.1, .05, 40), 0xd8cdb8, [-.4, -.022, .9], { shadow: false })); // the square at its foot
    // The lift's rails, tied to the tower, and its gate at the street.
    const { x, z, w, h } = LIFT, rails = []; for (const s of [-1, 1]) rails.push(rod(V(x - w / 2 - .06, 0, z + s * .5), V(x - w / 2 - .06, HIGH + h + .5, z + s * .5), .05));
    for (let y = 1.6; y < HIGH + h; y += 1.6) rails.push(rod(V(x - w / 2 - .06, y, z - .5), V(x - w / 2 - .06, y, z + .5), .03)); iron(rails, STEEL);
    // The deck: a glass floor in an iron frame, a railing of glass, a glass point at the corner. No roof: it stood between the town and whoever looks down from over her (issue 924).
    const { left, right, back, front } = DECK, wide = right - left, deep = front - back, cx = (left + right) / 2, cz = (back + front) / 2, y = HIGH;
    into(p.box(0xbfe4ee, [wide, .05, deep], [cx, y - .027, cz], { ...GLASS, opacity: .22, shadow: false })).renderOrder = 1;
    const frame = []; for (const gx of [left, cx, right]) frame.push(new THREE.BoxGeometry(.09, .12, deep).translate(gx, y - .07, cz)); for (let i = 0; i <= 4; i++) frame.push(new THREE.BoxGeometry(wide, .12, .09).translate(cx, y - .07, back + deep * i / 4));
    for (let i = 0; i < 4; i++) frame.push(rod(corner(HIGH - 1, i), V([right, right, left, left][i], y - .08, [front, back, back, front][i] * .8), .05));
    const T = ([px, pz], up = 0) => V(px, y + up, pz), A = T(POINT.a), E = T(POINT.b), P = T(POINT.tip), glass = new THREE.BufferGeometry().setFromPoints([T([left, back]), A, P, T([left, back]), P, E]); glass.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)); glass.computeVertexNormals();
    into(p.put(glass, 0xbfe4ee, [0, -.002, 0], { ...GLASS, opacity: .22, shadow: false, side: THREE.DoubleSide })).renderOrder = 1;
    for (const at of [A, E]) frame.push(rod(at.clone().setY(y - .07), P.clone().setY(y - .07), .05)); frame.push(rod(corner(HIGH - 2.2, 2), P.clone().setY(y - .1), .05)); iron(frame.map(g => g.index ? g.toNonIndexed() : g));
    // The railing: in front, where the lesson's camera looks in, only glass; open where the lift comes (its own doors stand there).
    const G = ([px, pz]) => V(px, 0, pz), top = [], sides = [[G(POINT.b), V(right, 0, back)], [G(POINT.a), G(POINT.tip)], [G(POINT.tip), G(POINT.b)], [V(right, 0, back), V(right, 0, front)], [V(right, 0, front), V(left, 0, front)], [V(left, 0, front), V(left, 0, z + w / 2)], [V(left, 0, z - w / 2), G(POINT.a)]];
    for (const [a, b] of sides) {
      const long = a.distanceTo(b), m = a.clone().add(b).multiplyScalar(.5), turn = Math.atan2(-(b.z - a.z), b.x - a.x); const bare = a.z === front && b.z === front; a.y = b.y = y + 1.02; if (!bare) top.push(rod(a, b, .028));
      const pane = into(p.put(new THREE.BoxGeometry(long, .86, .02), 0xd8f1f6, [m.x, y + .52, m.z], { ...GLASS, shadow: false })); pane.rotation.y = turn; pane.renderOrder = 2;
      const n = bare ? 0 : Math.max(1, Math.round(long / 1.25)); if (n) for (let i = 0; i <= n; i++) { const at = a.clone().lerp(b, i / n); top.push(rod(V(at.x, y, at.z), V(at.x, y + 1.02, at.z), .02)); }
    }
    const rail = iron(top, STEEL);
    iron([rod(V(x - w / 2 - .06, HIGH + h, z), V(x - w / 2 - .06, HIGH + h + 3.6, z), .045)]); into(p.ball(0xff5a48, .09, [x - w / 2 - .06, HIGH + h + 3.65, z], { emissive: 0xff3020, shadow: false })); // the mast, over the lift
    // The telescope at the railing.
    const scope = new THREE.Group(), lens = m => { scope.add(m); return m; }; scope.name = 'Yoga2Telescope'; into(scope);
    lens(p.post(STEEL, .045, 1.28, [SCOPE.x, y + .64, SCOPE.z])); lens(p.post(0x2f6f86, .075, .5, [SCOPE.x, y + SCOPE.y, SCOPE.z], { turn: [-82, 0, 0], metalness: .4 })); lens(p.ring(0xe9c46a, .075, .018, [SCOPE.x, y + SCOPE.y + .034, SCOPE.z - .25], {}));
    // The cabin stays where she is: a floor, a roof, glass round it, doors towards the tower. No shadow of it on the town, as of the iron: a black block slid over the houses.
    const cabin = new THREE.Group(), of = m => { cabin.add(m); return m; }; p.group.add(cabin);
    of(p.box(0x8f9aa0, [w, .06, w], [x, -.03, z], { metalness: .3, shadow: false })); of(p.box(STEEL, [w + .06, .1, w + .06], [x, h + .05, z], { metalness: .3, shadow: false })); of(p.box(0xfff3cf, [w * .5, .02, w * .5], [x, h - .01, z], { emissive: 0xffe7a8, shadow: false }));
    const bars = []; for (const a of [-1, 1]) for (const b of [-1, 1]) bars.push(rod(V(x + a * w / 2, 0, z + b * w / 2), V(x + a * w / 2, h, z + b * w / 2), .028)); of(p.put(p.merge(bars), STEEL, [0, 0, 0], { metalness: .3, shadow: false }));
    for (const s of [-1, 1]) of(p.box(0xd8f1f6, [w, h, .015], [x, h / 2, z + s * w / 2], { ...GLASS, opacity: .1, shadow: false })).renderOrder = 2;
    of(p.box(0xd8f1f6, [.015, h, w], [x - w / 2, h / 2, z], { ...GLASS, opacity: .1, shadow: false })).renderOrder = 2;
    const doors = [-1, 1].map(s => { const d = of(p.box(0xbfe4ee, [.02, h - .05, w / 2 - .02], [x + w / 2 + .02, h / 2, z + s * w / 4], { ...GLASS, opacity: .3, shadow: false })); d.renderOrder = 2; return [d, s]; });
    let up = HIGH;
    const show = second => { rail.visible = scope.visible = second == null || second < TOWN_VIEW.from || second >= TOWN_VIEW.to; up = heightAt(second); tower.position.y = -up; const open = doorAt(second); for (const [d, s] of doors) d.position.z = z + s * (w / 4 + open * w * .46); };
    show(null); p.group.updateMatrixWorld(true);
    const venue = p.done({ sky: 0xbfe0f2, fog: [70, 260], mat: { x: 0, z: 0, heading: 0 } }), { dispose } = venue;
    return { ...venue, dispose, update({ t = null } = {}) { show(t); },
      /** How high she is over the town's streets now (flow/overlook.js). */
      get overTown() { return up; }, get high() { return up > HIGH - .5; } };
  },
};
