// Who drives the town's taxi, and the inside of the car round it (issue 927): a cat in a driver's cap at the wheel, seats, a
// roof, window frames with the town going by in them. Seen only by the camera over the mirror (car-cameras.js), so
// it is there only while that picture is drawn. Metres from the middle of the car on the road: left +x, up, ahead +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kitten } from '../../show-kit/kitten.js?v=0.19.106';

export function createDriver() {
  const group = new THREE.Group(), own = []; group.name = 'Yoga2TaxiDriver';
  const mat = (color, options) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .8, ...options }); own.push(m); return m; };
  const add = (material, ...geometries) => { const g = mergeGeometries(geometries.map(x => (x.index ? x.toNonIndexed() : x))), m = new THREE.Mesh(g, material); own.push(g); group.add(m); return m; };
  const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
  // Two seats with their head rests, the bench behind them.
  add(mat(0x3d4348), ...[-.36, .36].flatMap(x => [box(.5, .62, .13, x, .78, -.3, -.14), box(.26, .17, .09, x, 1.2, -.36, -.14), box(.5, .14, .5, x, .45, -.05)]), box(1.24, .5, .14, 0, .74, -1.02, -.16));
  // The shell: doors to the windows' lower edge, the shelf, the roof, pillars.
  add(mat(0xe9b93a), ...[-1, 1].flatMap(s => [box(.05, .5, 2.1, s * .72, .62, -.2), box(.06, .62, .09, s * .69, 1.16, -.42), box(.06, .62, .1, s * .66, 1.16, -1.16)]));
  add(mat(0xd9d5cb), box(1.4, .04, 1.9, 0, 1.46, -.3), box(1.3, .05, .3, 0, .9, -1.2), box(1.34, .07, .06, 0, 1.42, -1.2));
  // The wheel, and the driver behind it: its paws on it, its cap with a shining badge.
  const wheel = new THREE.Group(); wheel.position.set(.36, .86, .33); wheel.rotation.x = -.5; group.add(wheel); const rim = new THREE.TorusGeometry(.165, .017, 8, 28), bar = new THREE.BoxGeometry(.3, .03, .02); own.push(rim, bar); const dark = mat(0x23282b); wheel.add(new THREE.Mesh(rim, dark), new THREE.Mesh(bar, dark));
  const cat = kitten({ look: 'grey', doing: 'sit', size: 1.75, seed: 2 }); cat.group.position.set(.36, .52, -.1); group.add(cat.group);
  const arm = new THREE.CapsuleGeometry(.036, .27, 4, 10), paw = new THREE.SphereGeometry(.05, 14, 10), fur = mat(0x9a9b9f), sock = mat(0xf0eeea); own.push(arm, paw);
  for (const s of [-1, 1]) { const from = new THREE.Vector3(.36 + s * .1, .86, .02), to = new THREE.Vector3(.36 + s * .155, .9, .31), a = new THREE.Mesh(arm, fur), p = new THREE.Mesh(paw, sock); a.position.copy(from).lerp(to, .5); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()); p.position.copy(to); group.add(a, p); }
  const cap = new THREE.Group(), crown = new THREE.CylinderGeometry(.085, .072, .05, 24), peak = new THREE.CylinderGeometry(.072, .072, .009, 24, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.5), badge = new THREE.SphereGeometry(.012, 10, 8); own.push(crown, peak, badge); const navy = mat(0x24406b);
  const c = new THREE.Mesh(crown, navy), k = new THREE.Mesh(peak, dark), b = new THREE.Mesh(badge, mat(0xf2c14e, { metalness: .5, roughness: .3 })); c.position.y = .022; k.position.set(0, 0, .012); b.position.set(0, .022, .08); cap.add(c, k, b); cap.position.set(0, .088, .004); cap.rotation.x = -.1; cat.head.add(cap);
  return {
    group,
    /** In the car where it is now, for the picture that is drawn next. It looks at the road, now and then into the camera. */
    sit({ x, y = 0, z, heading, pitch = 0 }, time = (globalThis.performance?.now?.() ?? 0) / 1000) {
      group.visible = true; group.position.set(x, y, z); group.rotation.set(-pitch, heading, 0, 'YXZ'); const glance = time % 9 > 6.8;
      cat.update(time, { noticed: true, toward: glance ? [-.5, .12] : [.12 * Math.sin(time * .8), 0] }); wheel.rotation.z = .12 * Math.sin(time * 1.1); group.updateMatrixWorld(true);
    },
    dispose() { for (const x of own) x.dispose(); cat.group.traverse(o => o.geometry?.dispose()); },
  };
}
