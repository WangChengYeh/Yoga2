// What is seen of the road up the hill (hill.js says where it runs): asphalt with a light line along each edge, the paved square on top, white posts on the valley's side.
import * as THREE from 'three';
import { HILL, HILL_SPOT, ROAD_UP, ROAD_DOWN, onHill } from './hill.js?v=0.19.140';
import { ROAD, offRoad } from './road.js?v=0.19.140';
import { groundOut, inCity } from './mountains.js?v=0.19.140';
import { groundAt } from './hill.js?v=0.19.140';

// The white posts stand only where the ground really falls away beside the road up (issue 1365 「為什麼馬路有圍欄在前方」:
// where it leaves the car's road they stood on its asphalt): POST_DROP metres or more below the road, and off the car's road.
export const POST_DROP = .6;
const groundBy = (x, z) => (inCity(x, z) ? groundAt(x, z) : Math.max(groundAt(x, z), groundOut(x, z)));
/** [x, y, z] of each post, w: half the road up's width. */
export function postSpots(w) {
  const out = [];
  for (let i = 20; i < ROAD_UP.samples.length; i += 8) {
    const [x, z, heading] = ROAD_UP.samples[i], y = ROAD_UP.heights[i], px = x - (w + .45) * Math.cos(heading), pz = z + (w + .45) * Math.sin(heading);
    if (onHill({ x, z }) || offRoad(px, pz) < ROAD.width / 2 + .3 || y - groundBy(px, pz) < POST_DROP) continue;
    out.push([px, y, pz]);
  }
  return out;
}

export function createHillRoad({ lowPower = false } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2HillRoad';
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x55595e, roughness: .9 }), paint = new THREE.MeshBasicMaterial({ color: 0xf1eee6 });
  // A strip beside the way: from `a` to `b` metres to its right, `up` over it.
  const strip = (ways, a, b, up, material, where = () => true) => {
    const at = [];
    for (const { samples, heights } of ways) for (let i = 2; i < samples.length; i += 2) {
      const p = [samples[i - 2], samples[i]], h = [heights[i - 2], heights[i]]; if (!where(p[1][0], p[1][1])) continue;
      const point = (k, side) => [p[k][0] - side * Math.cos(p[k][2]), h[k] + up, p[k][1] + side * Math.sin(p[k][2])], [la, lb, ra, rb] = [point(0, a), point(1, a), point(0, b), point(1, b)]; at.push(...la, ...ra, ...lb, ...lb, ...ra, ...rb);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.receiveShadow = true; group.add(m); return m;
  };
  asphalt.side = paint.side = THREE.DoubleSide; const w = HILL.wide / 2;
  strip([ROAD_UP, ROAD_DOWN], -w, w, .05, asphalt);
  const round = new THREE.Mesh(new THREE.RingGeometry(HILL.island.r - w, HILL.island.r + w, 56).rotateX(-Math.PI / 2), asphalt); round.position.set(HILL.island.x, HILL.top + .052, HILL.island.z); round.receiveShadow = true; group.add(round); // where it turns round the stop
  const single = (x, z) => !onHill({ x, z }) && x > 25.5; for (const s of [-1, 1]) strip([ROAD_UP], s * (w - .22) - .05, s * (w - .22) + .05, .075, paint, single);
  const square = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, .06, 40), new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: .95 })); square.position.set(HILL_SPOT.cx, HILL.top + .01, HILL_SPOT.cz + .4); square.receiveShadow = true; group.add(square);
  // The posts, where the ground falls away beside the road.
  const posts = postSpots(w);
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .08, .7, 7).translate(0, .35, 0), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .7 }), posts.length), m = new THREE.Matrix4(); posts.forEach((p, i) => post.setMatrixAt(i, m.makeTranslation(...p))); post.castShadow = !lowPower; group.add(post);
  return group;
}
