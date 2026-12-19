// The town's small things (the person, 2026-12-12: 「地圖頁面畫的很陽春，可以豐富點」): sidewalks,
// street lamps, flower beds, round trees among the pines, and on the sea side palms,
// umbrellas, a pier and boats. All fixed places (metres; x east, z south) so the map is the same
// every time; shared geometries, one draw per kind (InstancedMesh), no textures. Low power: the
// sidewalks, the trees and the beach only.
import * as THREE from 'three';
import { roundCrown } from './town-look.js?v=0.18.123';
import { TOWN, SHORE_Z, BLOCKS } from './level-layout.js?v=0.18.123';
import { treeSkin } from './tree-look.js?v=0.18.123';

const SIDE = TOWN.side;                             // sidewalk width
const sideMid = TOWN.road / 2 + SIDE / 2;           // the avenue's sidewalk: its middle, from the avenue's middle
const streetMid = TOWN.street / 2 + SIDE / 2;       // a street's sidewalk: its middle, from the street's middle
const far = TOWN.streets.at(-1) - TOWN.street / 2;  // the avenue's north end
const SEA_Z = SHORE_Z - 7;                         // the water's edge (play-world.js)

// Street lamps: on the sidewalks' outer edge, between the buildings, never on a door's spot.
export const LAMPS = Object.freeze(BLOCKS.flatMap(b => [ // the same in each block (issue 1070)
  ...[-4.5, -16.6, -20].flatMap(z => [[b - (sideMid + .2), z], [b + sideMid + .2, z]]),
  ...TOWN.streets.flatMap(z => [-14.2, -8.3, 8.3, 14.2].flatMap(x => [[b + x, z - streetMid - .2], [b + x, z + streetMid + .2]])),
]));
// Round trees (the pines are play-world.js TREES): beside the town, off the roads and lots.
export const ROUND_TREES = Object.freeze([[-16.7, -13.2], [16.8, -6.4], [-16.7, -5.2], [16.8, -21.5], [-18.6, -20.2], [16.6, -24]]);
// Flower beds between the near buildings and the car's road (never behind the coach).
export const FLOWERS = Object.freeze([[-4.5, .6], [4.5, .6], [-7.2, .5], [7.2, .5], [-9.9, .6], [9.9, .6]]);
// The beach: palms and umbrellas on the sand, a pier into the sea, boats out on it.
export const PALMS = Object.freeze([[-19, SHORE_Z - 2], [-13, SHORE_Z - 3.5], [-8.5, SHORE_Z - 1.8], [9.5, SHORE_Z - 2.2], [15, SHORE_Z - 3.6], [20, SHORE_Z - 1.6]]);
export const UMBRELLAS = Object.freeze([[-16, SHORE_Z - 4.6, 0xe4573d], [-10.5, SHORE_Z - 5, 0x2f8fd0], [12, SHORE_Z - 4.8, 0xf2b632], [17.5, SHORE_Z - 5.2, 0x3aa37a]]);
export const PIER = Object.freeze({ x: 6.5, from: SEA_Z + .6, to: SEA_Z - 12, w: 1.3 });
export const BOATS = Object.freeze([[-11, SEA_Z - 14, .5], [15, SEA_Z - 24, -.8], [-26, SEA_Z - 30, .2]]);

function instanced(geometry, material, places, set) {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  places.forEach((place, i) => { set(place, p, q, s); mesh.setMatrixAt(i, m.compose(p, q, s)); });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
const up = new THREE.Vector3(0, 1, 0);

export function addDecor(world, { lowPower = false } = {}) {
  const flat = (x, z, w, d, material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; world.add(m);
  };
  // Sidewalks along the avenue and both sides of each street, open where the roads meet.
  const walk = new THREE.MeshStandardMaterial({ color: 0xd3cbb8, roughness: 1 });
  const gaps = TOWN.streets.map(z => [z - TOWN.street / 2, z + TOWN.street / 2] /* up to the street: the corners are paved too */);
  let south = -.6;
  for (const [n, s] of [...gaps, [far - SIDE, far - SIDE]]) {
    if (s < south) for (const b of BLOCKS) for (const x of [-sideMid, sideMid]) flat(b + x, (south + s) / 2, SIDE, south - s, walk, -.0017);
    south = n;
  }
  // The streets' sidewalks, broken at each block's avenue; between the blocks too, where the streets run on (issue 1070).
  const cuts = [...BLOCKS].sort((p, q) => p - q), inner = TOWN.road / 2 + SIDE;
  for (const z of TOWN.streets) for (const side of [-1, 1]) {
    let a = cuts[0] - TOWN.halfStreet;
    for (const c of cuts) { flat((a + c - inner) / 2, z + side * streetMid, c - inner - a, SIDE, walk, -.0017); a = c + inner; }
    flat((a + TOWN.halfStreet) / 2, z + side * streetMid, TOWN.halfStreet - a, SIDE, walk, -.0017);
  }
  if (!lowPower) {
    // Street lamps: a dark pole and a warm globe.
    const pole = instanced(new THREE.CylinderGeometry(.05, .07, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: .6, metalness: .4 }), LAMPS, ([x, z], p) => p.set(x, 1.3, z));
    const globe = instanced(new THREE.SphereGeometry(.17, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffd98a, emissiveIntensity: .6 }), LAMPS, ([x, z], p) => p.set(x, 2.7, z));
    pole.castShadow = true; world.add(pole, globe);
    // Flower beds: a soil edge and a few bright blooms.
    const bed = instanced(new THREE.BoxGeometry(1.6, .12, .7), new THREE.MeshStandardMaterial({ color: 0x6b4f37, roughness: 1 }), FLOWERS, ([x, z], p) => p.set(x, .06, z));
    world.add(bed);
    const colors = [0xe85d75, 0xf4c542, 0xf7f3ea, 0xb06fd8], blooms = [];
    FLOWERS.forEach(([x, z], k) => { for (let i = 0; i < 6; i++) blooms.push([x - .6 + (i % 3) * .6, z - .15 + Math.floor(i / 3) * .3, colors[(i + k) % colors.length]]); });
    for (const color of colors) {
      const these = blooms.filter(b => b[2] === color);
      world.add(instanced(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshStandardMaterial({ color, roughness: .8 }), these, ([x, z], p) => p.set(x, .2, z)));
    }
  }
  // Round trees: a trunk and a ball of leaves, lighter than the pines.
  const trunk = instanced(new THREE.CylinderGeometry(.13, .18, 1.6, 6), treeSkin(new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 1 }), 'bark'), ROUND_TREES, ([x, z], p) => p.set(x, .8, z));
  const crown = instanced(roundCrown(lowPower ? 0 : 1), treeSkin(new THREE.MeshStandardMaterial({ color: 0x6f9e4f, roughness: .9 }), 'leaves'), ROUND_TREES, ([x, z], p, q, s) => { p.set(x, 0, z); });
  trunk.castShadow = crown.castShadow = !lowPower; world.add(trunk, crown);
  // Palms: a leaning trunk and a flat star of leaves.
  const palmTrunk = instanced(new THREE.CylinderGeometry(.1, .16, 3.2, 6), treeSkin(new THREE.MeshStandardMaterial({ color: 0x9c7b55, roughness: 1 }), 'bark'), PALMS, ([x, z], p, q) => {
    const lean = (x > 0 ? -1 : 1) * .18; q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean); p.set(x - Math.sin(lean) * 1.6, 1.55, z);
  });
  const palmLeaves = instanced(new THREE.ConeGeometry(1.5, .5, 7), treeSkin(new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: .9, flatShading: true }), 'leaves'), PALMS, ([x, z], p, q) => {
    const lean = (x > 0 ? -1 : 1) * .18; p.set(x - Math.sin(lean) * 3.2, 3.2, z); q.setFromAxisAngle(up, x);
  });
  palmTrunk.castShadow = palmLeaves.castShadow = !lowPower; world.add(palmTrunk, palmLeaves);
  if (lowPower) return world;
  // Beach umbrellas: a pole and a striped-looking cone, one colour each.
  world.add(instanced(new THREE.CylinderGeometry(.03, .03, 2, 5), new THREE.MeshStandardMaterial({ color: 0xf2efe8 }), UMBRELLAS, ([x, z], p) => p.set(x, 1, z)));
  for (const [x, z, color] of UMBRELLAS) {
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.1, .45, 10), new THREE.MeshStandardMaterial({ color, roughness: .7, flatShading: true }));
    top.position.set(x, 2.05, z); top.castShadow = true; world.add(top);
    const towel = new THREE.Mesh(new THREE.PlaneGeometry(.7, 1.5), new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 1 }));
    towel.rotation.x = -Math.PI / 2; towel.position.set(x + .9, .004, z + .3); world.add(towel);
  }
  // A wooden pier: planks on posts.
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(PIER.w, .12, PIER.from - PIER.to), wood);
  deck.position.set(PIER.x, .25, (PIER.from + PIER.to) / 2); deck.castShadow = deck.receiveShadow = true; world.add(deck);
  const posts = [];
  for (let z = PIER.from - 1; z > PIER.to; z -= 2.5) posts.push([PIER.x - PIER.w / 2, z], [PIER.x + PIER.w / 2, z]);
  world.add(instanced(new THREE.CylinderGeometry(.08, .08, .7, 6), wood, posts, ([x, z], p) => p.set(x, .05, z)));
  // Boats: a white hull and a sail.
  for (const [x, z, turn] of BOATS) {
    const boat = new THREE.Group(); boat.position.set(x, .05, z); boat.rotation.y = turn;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(.9, .35, 2.4), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .6 })); hull.position.y = .15;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.2, 5), new THREE.MeshStandardMaterial({ color: 0x5b5148 })); mast.position.y = 1.4;
    const sailShape = new THREE.Shape(); sailShape.moveTo(0, 0); sailShape.lineTo(0, 1.9); sailShape.lineTo(1, 0); sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshStandardMaterial({ color: 0xfbfaf5, side: THREE.DoubleSide })); sail.position.set(0, .45, .1); sail.rotation.y = Math.PI / 2;
    boat.add(hull, mast, sail); world.add(boat);
  }
  return world;
}
