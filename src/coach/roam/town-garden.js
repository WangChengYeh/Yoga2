// What makes the town a pretty place to walk in (the person, 2026-12-17: 「整個城市要非常漂亮」): cherry trees that lose petals, strings of
// little flags and warm bulbs from lamp to lamp over the walkways, a flower of stones where two walkways cross. Nothing is fetched;
// each kind is one draw call; update(second) moves the petals.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN, BLOCKS, BACK } from './level-layout.js?v=0.19.108';
import { LAMPS } from './play-decor.js?v=0.19.108';
import { roundCrown } from './town-look.js?v=0.19.108';
import { treeSkin } from './tree-look.js?v=0.19.108';

/** The cherry trees: [x, z, size], between the backs of the houses and beside the town. Their trunks stand in nobody's way; their crowns begin over her head. */
export const BLOSSOMS = Object.freeze([-1, 1].flatMap(k => [[k * BACK, -12.4, .86], [k * BACK, 6.6, .86], [k * 36, 9.3, .86], [k * 36, -9.3, .86]]).map(Object.freeze)); // where the houses stand back to back, and by the car's road (issue 1285)
/** The strings: [x, z, x, z], each from one lamp to the one over the way. */
export const STRINGS = Object.freeze(LAMPS.flatMap(([x, z], i) => LAMPS.slice(i + 1).filter(([a, b]) => { // two lamps face to face over a walkway
  const across = TOWN.street + 2 * TOWN.side, over = (m, ways) => ways.some(w => Math.abs(m - w) < .01);
  return (b === z && Math.abs(Math.abs(a - x) - across) < .6 && over((a + x) / 2, BLOCKS.flatMap(k => TOWN.avenues.map(v => k + v)))) || (a === x && Math.abs(Math.abs(b - z) - across) < .6 && over((b + z) / 2, TOWN.streets)); }).map(([a, b]) => Object.freeze([x, z, a, b]))));
const PINK = [0xf7a6c2, 0xfbc4d6, 0xf48fb2, 0xfddbe6], FLAG = [0xff6f7d, 0xffc94d, 0x58b7e8, 0x7ccf7a, 0xffffff, 0xb784e8], HIGH = 2.62, SAG = .32, FALLING = 110;
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

function cutOut(size, draw) {
  const canvas = globalThis.document?.createElement('canvas'); if (!canvas?.getContext) return null;
  canvas.width = canvas.height = size; draw(canvas.getContext('2d'), size); const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// A flower of stones, seen from above: rings of tiles and eight petals.
const medallion = () => cutOut(512, (g, w) => {
  const m = w / 2, ring = (r0, r1, n, colors) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + .93) / n * Math.PI * 2; g.beginPath(); g.arc(m, m, r1 * m, a, b); g.arc(m, m, r0 * m, b, a, true); g.closePath(); g.fillStyle = colors[i % colors.length]; g.fill(); } };
  g.fillStyle = '#efe5d2'; g.beginPath(); g.arc(m, m, m * .985, 0, 7); g.fill();
  ring(.88, .97, 48, ['#c98f6b', '#b9785a']); ring(.79, .865, 40, ['#4f9d94', '#6fb9ad']); ring(.74, .775, 64, ['#e7c27a']);
  for (const [n, long, wide, colors, off] of [[8, .7, .2, ['#e98aa2', '#f2a7b8'], 0], [8, .52, .15, ['#f7cdd6', '#fbe0e4'], Math.PI / 8]]) for (let i = 0; i < n; i++) { g.save(); g.translate(m, m); g.rotate(i / n * Math.PI * 2 + off); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wide * m, -long * m * .35, wide * m, -long * m * .75, 0, -long * m); g.bezierCurveTo(-wide * m, -long * m * .75, -wide * m, -long * m * .35, 0, 0); g.fillStyle = colors[i % 2]; g.fill(); g.lineWidth = 3; g.strokeStyle = '#efe5d2'; g.stroke(); g.restore(); }
  ring(.0, .17, 1, ['#efe5d2']); ring(.0, .145, 12, ['#f0c255', '#e3a93c']);
});
const fallen = () => cutOut(256, (g, w) => { for (let i = 0; i < 340; i++) { const a = rnd(i, 1) * 6.28, r = Math.sqrt(rnd(i, 2)) * .48 * w, s = 2 + rnd(i, 3) * 2.2; g.fillStyle = ['#f9b8cd', '#fdd9e4', '#f59dbb'][i % 3]; g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, s * 1.5, s, a * 3, 0, 7); g.fill(); } });

/** layer(mesh, y) lays a flat picture on the ground in its order (play-world.js). → { update(second) } */
export function createGarden(world, { layer, lowPower = false } = {}) {
  const o = new THREE.Object3D(), c = new THREE.Color(), many = (g, material, n, set) => { const m = new THREE.InstancedMesh(g, material, n); for (let i = 0; i < n; i++) { o.rotation.set(0, 0, 0); o.scale.setScalar(1); set(i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } world.add(m); return m; };
  const lay = (map, size, places, y) => { if (!map) return; const flat = mergeGeometries(places.map(([x, z, s = 1]) => new THREE.PlaneGeometry(size * s, size * s).translate(x, -z, 0))), m = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ map, alphaTest: .5, roughness: .95 })); m.rotation.x = -Math.PI / 2; layer(m, y); };
  lay(medallion(), 4.4, BLOCKS.flatMap(b => TOWN.avenues.flatMap(a => TOWN.streets.map(z => [b + a, z]))), -.0145); // where the walkways cross
  const trunk = mergeGeometries([new THREE.CylinderGeometry(.09, .16, 1.7, 7).translate(0, .85, 0), new THREE.CylinderGeometry(.04, .07, .9, 5).rotateZ(-.7).translate(.3, 1.85, .05), new THREE.CylinderGeometry(.04, .07, .9, 5).rotateZ(.75).translate(-.3, 1.8, -.08)]);
  many(trunk, treeSkin(new THREE.MeshStandardMaterial({ color: 0x6b4a3e, roughness: 1 }), 'bark'), BLOSSOMS.length, i => { const [x, z, s] = BLOSSOMS[i]; o.position.set(x, 0, z); o.rotation.y = i * 1.9; o.scale.setScalar(s); });
  const crown = many(roundCrown(lowPower ? 0 : 1), treeSkin(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, emissive: 0xf7a6c2, emissiveIntensity: .12 }), 'leaves'), BLOSSOMS.length, (i, m) => { const [x, z, s] = BLOSSOMS[i]; o.position.set(x, .1, z); o.rotation.y = i * 1.9; o.scale.set(s, s * .86, s); m.setColorAt(i, c.setHex(PINK[i % 3])); });
  if (lowPower) return { update() {} };
  // Tufts of lighter blossom over each crown.
  const tufts = BLOSSOMS.flatMap(([x, z, s], i) => Array.from({ length: 13 }, (_, k) => { const a = k * 2.4 + i, up = 1.75 + 1.35 * rnd(i * 13 + k, 4), r = s * (1.12 - .55 * Math.max(0, up - 2.2)); return [x + Math.cos(a) * r, up * s, z + Math.sin(a) * r, s * (.24 + .16 * rnd(i * 13 + k, 5))]; }));
  many(new THREE.IcosahedronGeometry(1, 2), crown.material, tufts.length, (i, m) => { const [x, y, z, s] = tufts[i]; o.position.set(x, y, z); o.scale.set(s, s * .8, s); m.setColorAt(i, c.setHex(PINK[(i * 7) % 4])); });
  lay(fallen(), 3.1, BLOSSOMS, -.0143);
  // The strings: a thin cord that hangs a little, flags on it and bulbs between them.
  const cords = [], flags = [], bulbs = [];
  for (const [x0, z0, x1, z1] of STRINGS) {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / .42), at = u => new THREE.Vector3(x0 + (x1 - x0) * u, HIGH - 4 * SAG * u * (1 - u), z0 + (z1 - z0) * u), turn = Math.atan2(-(z1 - z0), x1 - x0);
    cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 16, .009, 3));
    for (let i = 1; i < n; i++) (i % 2 ? flags : bulbs).push([at(i / n), turn]);
  }
  world.add(new THREE.Mesh(mergeGeometries(cords), new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1 })));
  const triangle = new THREE.BufferGeometry(); triangle.setAttribute('position', new THREE.Float32BufferAttribute([-.13, 0, 0, 0, -.27, 0, .13, 0, 0], 3)); triangle.computeVertexNormals();
  many(triangle, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide }), flags.length, (i, m) => { o.position.copy(flags[i][0]); o.rotation.y = flags[i][1]; m.setColorAt(i, c.setHex(FLAG[i % FLAG.length])); });
  many(new THREE.SphereGeometry(.045, 8, 6).translate(0, -.05, 0), new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffcf70, emissiveIntensity: .9 }), bulbs.length, i => { o.position.copy(bulbs[i][0]); });
  // The petals: each falls from its tree again and again, turning as it goes.
  const petals = many(new THREE.PlaneGeometry(.07, .05), new THREE.MeshBasicMaterial({ color: 0xfdc3d5, side: THREE.DoubleSide }), FALLING, () => {}); petals.name = 'Yoga2Petals'; petals.frustumCulled = false;
  const update = t => {
    for (let i = 0; i < FALLING; i++) { const [x, z, s] = BLOSSOMS[i % BLOSSOMS.length], u = (t * (.1 + .05 * rnd(i, 6)) + rnd(i, 7)) % 1, a = rnd(i, 8) * 6.28, r = s * (.3 + .9 * rnd(i, 9)) + u * .8;
      o.position.set(x + Math.cos(a) * r + .16 * Math.sin(t * 1.7 + i) + u * .5, 2.3 * s * (1 - u) + .02, z + Math.sin(a) * r + .16 * Math.cos(t * 1.3 + i)); o.rotation.set(t * 2.1 + i, t * 1.4 + i * 2, i); o.scale.setScalar(1); o.updateMatrix(); petals.setMatrixAt(i, o.matrix); }
    petals.instanceMatrix.needsUpdate = true;
  };
  update(0); return { update };
}
