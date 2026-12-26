// The hills round the city (issue 844: 「city 一邊有山一邊面海」; issue 990: 「馬路後面就是平緩的山坡、漂亮的草地」): behind the car's road the
// ground rises gently, grass all the way up, down to the beach at both ends; the sea side stays open. Issue 853's rock is left in a few stones. Issue 853 (「山的貼圖太陽春」): layered rock with
// cracks, grass growing over it, folds and peaks, pines, round trees, bushes and stones. The two pictures (rock, grass) are
// worked out here, nothing is fetched, the same every time. Three sides: the one a camera comes to stand in is not drawn, so it looks out over the city.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { levelled, bare, SHIFT } from './hill.js?v=0.20.107';
import { ROAD, offRoad, roadAt, roadLength } from './road.js?v=0.20.107';
import { treeSkin } from './tree-look.js?v=0.20.107';

const PAST = 10;                                     // it runs on this far past the road's ends, falling to the sand
export const FOOT = ROAD.width / 2 + .9;             // the rock's foot: metres from the road's middle
const SHAPE = [[FOOT, -.15], [FOOT + 1, .2], [FOOT + 4, 1.1], [FOOT + 9, 2.8], [FOOT + 16, 5.3], [FOOT + 25, 8.6], [FOOT + 36, 11.8], [FOOT + 48, 10], [FOOT + 62, -.5]]; // a gentle slope, no wall
const LENGTH = roadLength();
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// Smooth noise, 0 to 1, the same every time; with `every` it comes round again after that many steps (a picture that tiles).
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise(x, y, every = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), w = v => (every ? ((v % every) + every) % every : v), u = smooth(x - x0), v = smooth(y - y0);
  const a = hash(w(x0), w(y0)), b = hash(w(x0 + 1), w(y0)), c = hash(w(x0), w(y0 + 1)), e = hash(w(x0 + 1), w(y0 + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
}
/** The ground's height `out` metres outside the road's middle, d metres along it. */
export function heightAt(d, out) {
  let i = 1; while (i < SHAPE.length - 1 && SHAPE[i][0] < out) i++;
  const [a, ha] = SHAPE[i - 1], [b, hb] = SHAPE[i], h = ha + (hb - ha) * Math.max(0, Math.min(1, (out - a) / (b - a)));
  const high = smooth((out - FOOT - 4) / 20); // soft swells further up, the meadow by the road smooth
  const wave = 1 + .08 * Math.sin(d * .17 + 1) + high * (.3 * (noise(d * .06, out * .05) - .5) + .12 * (noise(d * .15 + 9, out * .12) - .5));
  return h <= 0 ? h : h * wave * smooth((d + PAST) / 13) * smooth((LENGTH + PAST - d) / 13);
}
// The rock face goes in and out: ribs, gullies, ledges.
const place = (d, out) => { const o = out, p = roadAt(d); const x = p.x - o * Math.cos(p.heading), z = p.z + o * Math.sin(p.heading); return [x, out <= FOOT ? heightAt(d, out) : levelled(x, z, heightAt(d, out)), z]; }; // cut for the road up to the tower (hill.js); the foot stays on the ground (issue 1361: 「山壁一片白」, raised with the tower's hill it hung in the air and a low camera saw the sky under it), so by the tower the rock goes up as a wall
/** Which of the three sides d metres along the road belongs to: 0 west, 1 south, 2 east (they meet in the corners). */
const CORNERS = [(ROAD.z - ROAD.corner - ROAD.end) + ROAD.corner * Math.PI / 4, LENGTH - (ROAD.z - ROAD.corner - ROAD.end) - ROAD.corner * Math.PI / 4];
export const sideAt = d => (d < CORNERS[0] ? 0 : d < CORNERS[1] ? 1 : 2);
/** Which side a place outside the town is on (0 west, 1 south, 2 east): the hill with the tower is on the east one. */
export const sideOf = (x, z) => sideAt(alongAt(x, z));
// Where along the road a place is nearest: d, metres (for heightAt).
const ALONG = Array.from({ length: Math.ceil(LENGTH) + 1 }, (_, d) => { const p = roadAt(d); return [p.x, p.z]; });
const alongAt = (x, z) => { let best = Infinity, at = 0; ALONG.forEach(([a, b], d) => { const k = (a - x) ** 2 + (b - z) ** 2; if (k < best) { best = k; at = d; } }); return at; };
export const inCity = (x, z) => x < ROAD.x && x > -ROAD.west && z < ROAD.z;
/** The ground's height at (x, z) outside the road: the slope, and the hill with the tower cut into it. */
// The rock as it is drawn (place()): the car's road and its edge lie flat. Cut for the hill's road there too, the lane beside the hill
// counted as 4 m high, and the camera behind the taxi was put straight above it (issue 2202).
export const groundOut = (x, z) => { const out = offRoad(x, z), y = heightAt(alongAt(x, z), out); return out <= FOOT ? y : levelled(x, z, y); };
const MIDDLE = Object.freeze({ x: 0, y: 0, z: -10 }), STEPS = 24; let asked = null, said = -1;
/** The side that stands between a camera and the town: its ground rises over the line from the camera down to the town's middle. That side is
 *  not drawn; -1: none. Issue 992 (「山坡透視了」): the whole side was hidden whenever the camera was over it, the hill with the tower too; now one
 *  over the slope that sees the town over it sees the slope as well. */
export function sideOver(p) {
  if (asked && asked.x === p.x && asked.y === p.y && asked.z === p.z) return said; asked = { x: p.x, y: p.y, z: p.z }; said = -1;
  for (let k = 0; k < STEPS; k++) {
    const t = k / STEPS, x = p.x + (MIDDLE.x - p.x) * t, y = p.y + (MIDDLE.y - p.y) * t, z = p.z + (MIDDLE.z - p.z) * t;
    if (offRoad(x, z) < FOOT || inCity(x, z)) break;
    if (groundOut(x, z) > y - .3) { said = z - ROAD.z > Math.abs(x) - (x < 0 ? ROAD.west : ROAD.x) ? 1 : x < 0 ? 0 : 2; break; }
  }
  return said;
}
const foot = d => { const p = roadAt(d), o = FOOT - .32; return [p.x - o * Math.cos(p.heading), 0, p.z + o * Math.sin(p.heading)]; };
/** What grows there: [x, y, z, size, side, kind]; kind 0 a pine, 1 a round tree, 2 a bush, 3 a stone at the foot. In groups, with meadows between. */
export const GROWS = Object.freeze(Array.from({ length: 520 }, (_, i) => {
  const d = -6 + (((i * .618034) % 1) + .03 * (hash(i, 21) - .5)) * (LENGTH + 12), r = hash(i, 13), /* scattered, not in rows */ q = hash(i, 7), kind = i % 9 === 0 ? 3 : i % 4 === 1 ? 2 : i % 4 === 3 ? 1 : 0;
  const out = FOOT + (kind === 3 ? -.32 : kind === 2 ? 2 + r * 17 : 3.6 + r * 19), [x, y, z] = kind === 3 ? foot(d) : place(d, out);
  if (kind < 3 && bare(x, z) || kind === 3 && z < -12 + SHIFT.z && z > -27 + SHIFT.z && x > 0) return null; // the road up, and where it leaves the other
  if (kind < 2 && noise(d * .16, out * .16 + 5) < .42) return null;
  return Object.freeze([x, y - (kind === 3 ? .04 : .25), z, [.75 + q * .75, .7 + q * .6, .35 + q * .45, .2 + q * .38][kind], sideAt(d), kind]);
}).filter(g => g && g[1] > -.3));

// The two pictures, TILE pixels, each comes round at its edges. Rock: layers that dip and wave, dark joints between them, cracks
// down through them, grains. Grass: tufts, darker and yellower patches.
const TILE = 256;
function picture(draw) {
  const data = new Uint8Array(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const c = draw(x / TILE, y / TILE), i = (y * TILE + x) * 4; for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, c[k])); data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, TILE, TILE); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const rockPicture = () => picture((u, v) => {
  const bend = noise(u * 4, v * 4, 4), layer = v * 9 + bend * 1.3 + .35 * noise(u * 16, v * 16, 16), n = Math.floor(layer), f = layer - n;
  const crack = Math.abs(noise(u * 10 + 2 * noise(u * 8, v * 8, 8), v * 3, 0) - .5) < .022 && u > .03 && u < .97 ? .72 : 1, grain = noise(u * 64, v * 64, 64) * .16 + noise(u * 128, v * 128, 128) * .12;
  const k = (.72 + .3 * hash(((n % 9) + 9) % 9, 3) + grain) * (f < .12 ? .66 + f * 2.8 : f > .86 ? 1.1 : 1) * crack, warm = hash(((n % 9) + 9) % 9, 11);
  return [(168 + warm * 16) * k, (155 + warm * 7) * k, (138 - warm * 4) * k];
});
const grassPicture = () => picture((u, v) => {
  const patch = noise(u * 5, v * 5, 5), tuft = noise(u * 32, v * 32, 32), blade = noise(u * 128, v * 64, 64), k = .68 + .24 * tuft + .26 * blade;
  return [(132 + patch * 46) * k, (172 + patch * 18) * k, (96 + patch * 12) * k];
});
// The rock's and the grass's picture on one ground: `grass` (0 to 1, each corner's) says which, and the edge between them follows the rock's
// own layers. Each picture is laid twice, small and large, so that its repeating is not seen.
function groundMaterial() {
  const material = new THREE.MeshStandardMaterial({ map: rockPicture(), vertexColors: true, roughness: 1 }), green = grassPicture();
  material.onBeforeCompile = shader => {
    shader.uniforms.grassMap = { value: green };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float grass; varying float vGrass;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvGrass = grass;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D grassMap; varying float vGrass;').replace('#include <map_fragment>', `
      vec3 stone = mix(texture2D(map, vMapUv / 6.).rgb, texture2D(map, vMapUv / vec2(21., 15.) + .37).rgb, .4);
      vec3 turf = mix(texture2D(grassMap, vMapUv / 4.5).rgb, texture2D(grassMap, vMapUv / 23. + .21).rgb, .5);
      diffuseColor.rgb *= mix(stone, turf, smoothstep(.42, .6, vGrass + (stone.g - .26) * 1.1));`);
  };
  material.addEventListener('dispose', () => green.dispose());
  return material;
}

// The shapes of what grows, with their shades in the corners: darker below, lighter at the tips.
function shaped(parts) {
  const at = [], tint = [], c = new THREE.Color();
  for (const [geometry, low, high] of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position; g.computeBoundingBox(); const { min, max } = g.boundingBox;
    for (let i = 0; i < p.count; i++) { at.push(p.getX(i), p.getY(i), p.getZ(i)); c.setHex(low).lerp(new THREE.Color(high), (p.getY(i) - min.y) / (max.y - min.y)); tint.push(c.r, c.g, c.b); }
  }
  // Points in one place are one point: the light goes round a crown smoothly, not in facets (issue 991: 「一塊一塊」).
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); const one = mergeVertices(out, 1e-4); one.computeVertexNormals(); return one;
}
const lumpy = (r, squash, seed) => { const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .82 + .36 * noise(p.getX(i) / r * 1.7 + seed, p.getY(i) / r * 1.7 + p.getZ(i) / r * 2.3 + 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k); } return g; };
const KINDS = [
  () => shaped([[new THREE.CylinderGeometry(.1, .15, .9, 5).translate(0, .45, 0), 0x4d3a2a, 0x6b5138], ...[[1, 1.5, .6], [.78, 1.35, 1.35], [.52, 1.2, 2.1]].map(([r, h, y], i) => [new THREE.ConeGeometry(r, h, 14).rotateY(i * .5).translate(0, y + h / 2, 0), 0x2f5237, 0x5d8a56])]),
  () => shaped([[new THREE.CylinderGeometry(.1, .16, 1.2, 5).translate(0, .6, 0), 0x5a4633, 0x75593f], [lumpy(.95, .9, 2).translate(0, 1.85, 0), 0x4c7138, 0x8aae5c], [lumpy(.6, .9, 5).translate(.6, 1.45, .2), 0x4c7138, 0x7da152]]),
  () => shaped([[lumpy(.8, .7, 8).translate(0, .4, 0), 0x47693a, 0x87a65a]]),
  () => shaped([[lumpy(.8, .7, 12).translate(0, .25, 0), 0x6f675c, 0xb0a594]]),
];

export function createMountains({ lowPower = false } = {}) {
  const steps = Math.round((lowPower ? 96 : 168) * LENGTH / 146), rows = []; // as close along the road however long it runs (issue 1285: on to the sand) // rows: metres out; close together on the rock, wider up the slopes
  for (let k = 1; k < SHAPE.length; k++) { const n = k < 4 ? (lowPower ? 2 : 4) : k < 7 ? (lowPower ? 6 : 8) : 3 /* close enough for the road up to lie in it */; for (let j = 0; j < n; j++) rows.push(SHAPE[k - 1][0] + (SHAPE[k][0] - SHAPE[k - 1][0]) * j / n); } rows.push(SHAPE.at(-1)[0]);
  const at = [], uv = [], tint = [], grass = [], R = rows.length, d = i => -PAST + (LENGTH + 2 * PAST) * i / steps, sides = [[], [], []];
  for (let i = 0; i <= steps; i++) { let up = 0, was = null; for (const out of rows) {
    const p = place(d(i), out); if (was) up += Math.hypot(p[0] - was[0], p[1] - was[1], p[2] - was[2]); was = p; at.push(...p); uv.push(d(i), up);
    // Grass above the rock, and down into its gullies; bare stone here and there on the slopes; deep folds are darker.
    // Grass from the road's edge up; a meadow's light and darker patches, no bare rock.
    const fold = noise(d(i) * .12 + 9, out * .1); grass.push(smooth((out - FOOT + .2) / .6));
    const k = .9 + .16 * fold + .06 * noise(d(i) * .5, out * .4); tint.push(k, k, k * .97);
  } }
  for (let i = 0; i < steps; i++) for (let k = 0; k < R - 1; k++) { const a = i * R + k, b = a + R; sides[sideAt(d(i + .5))].push(a, a + 1, b, b, a + 1, b + 1); }
  const shared = new THREE.BufferGeometry(); for (const [name, list, n] of [['position', at, 3], ['uv', uv, 2], ['color', tint, 3], ['grass', grass, 1]]) shared.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  shared.setIndex(sides.flat()); shared.computeVertexNormals();
  const group = new THREE.Group(), ground = groundMaterial(), plant = treeSkin(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })), m = new THREE.Matrix4(), turn = new THREE.Matrix4(), shade = new THREE.Color(), shapes = KINDS.map(make => make()); group.name = 'Yoga2Mountains'; /* userData.whole: somebody is up there (play-mode.js, flow/overlook.js): no side is left out */
  const seenFrom = new THREE.Vector3(), from = camera => group.worldToLocal(seenFrom.copy(camera.position)); // the town may lie deep under the camera (flow/overlook.js)
  // A side not drawn takes all on it along (issue 1159, 「山上道路不對」: the road up the hill stayed in the air before the town): its
  // rock and trees as they are drawn, and what others put on it (alongSide: the road up the hill, the tower's house) each frame by
  // follow(camera); follow(null): all of them (the tower's top sees everything). One answer for all: hidden().
  const hidden = (side, camera) => Boolean(camera) && !group.userData.whole && sideOver(from(camera)) === side, along = [];
  group.userData.alongSide = (object, side) => { along.push([object, side]); return object; };
  group.userData.forget = object => { const i = along.findIndex(([o]) => o === object); if (i >= 0) along.splice(i, 1); };
  group.userData.follow = camera => { for (const [object, side] of along) object.visible = !hidden(side, camera); };
  sides.forEach((index, side) => {
    const geometry = new THREE.BufferGeometry(); for (const [name, attribute] of Object.entries(shared.attributes)) geometry.setAttribute(name, attribute); geometry.setIndex(index);
    const rock = new THREE.Mesh(geometry, ground); rock.name = 'Yoga2Rock'; rock.onBeforeRender = (_, __, camera) => geometry.setDrawRange(0, hidden(side, camera) ? 0 : Infinity); group.add(rock);
    shapes.forEach((shape, kind) => {
      const mine = GROWS.filter((g, i) => g[4] === side && g[5] === kind && (!lowPower || i % 2 === 0)), all = new THREE.InstancedMesh(shape, plant, mine.length);
      mine.forEach(([x, y, z, s], i) => { all.setMatrixAt(i, m.makeScale(s, s * (.9 + .3 * hash(i, 2)), s).premultiply(turn.makeRotationY(i * 2.4)).setPosition(x, y, z)); const k = .82 + .36 * hash(i, 5); all.setColorAt(i, kind === 1 && i % 3 === 0 ? shade.setRGB(...(i % 2 ? [3.3, .95, 5.2] : [3.7, 1.35, 6.8])).multiplyScalar(k) /* in blossom */ : shade.setRGB(k * (kind === 3 ? 1 : .92 + .25 * hash(i, 6)), k, k)); });
      all.onBeforeRender = (_, __, camera) => { all.count = hidden(side, camera) ? 0 : mine.length; }; group.add(all);
    });
  });
  return group;
}
