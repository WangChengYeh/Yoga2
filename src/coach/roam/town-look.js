// How the town looks (issue 932, 「城市不夠漂亮」): grass with blades and clover, the soft shadow under whatever stands on it,
// walls darker at the foot with a little grain, hedges and flowers round the houses, a sky that is deeper above with clouds in
// it, the sea light near the sand. Everything is worked out here, nothing is fetched; each kind is one draw call.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWN, SHORE_Z, gateSpots, GATES_PER_MAP, onLot } from './level-layout.js?v=0.19.138';
import { treeSkin } from './tree-look.js?v=0.19.138';

const random = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function picture(w, h, draw, { repeat = false, color = true } = {}) {
  const canvas = globalThis.document?.createElement('canvas'); if (!canvas?.getContext) return null;
  canvas.width = w; canvas.height = h; draw(canvas.getContext('2d'), w, h); const t = new THREE.CanvasTexture(canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/** The grass: one picture of GRASS metres, over and over; its wide patches do not show where it begins again. */
const GRASS = 9;
export function grassOn(material, size, low = false) {
  const map = picture(low ? 256 : 512, low ? 256 : 512, (g, w) => {
    const rnd = random(11), k = w / 512; g.fillStyle = '#f1f4e4'; g.fillRect(0, 0, w, w);
    const round = (x, y, f) => { for (const a of [-w, 0, w]) for (const b of [-w, 0, w]) f(x + a, y + b); };
    for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * w, r = (50 + rnd() * 80) * k, dark = rnd() < .55; round(x, y, (X, Y) => { const s = g.createRadialGradient(X, Y, 0, X, Y, r); s.addColorStop(0, dark ? 'rgba(150,178,120,.30)' : 'rgba(255,250,205,.34)'); s.addColorStop(1, 'rgba(200,215,170,0)'); g.fillStyle = s; g.fillRect(X - r, Y - r, 2 * r, 2 * r); }); }
    for (let i = 0; i < 5200; i++) { const x = rnd() * w, y = rnd() * w, l = (3 + rnd() * 5) * k, a = (rnd() - .5) * 1.2; g.strokeStyle = rnd() < .5 ? 'rgba(120,152,92,.32)' : 'rgba(255,255,214,.42)'; g.lineWidth = 1.1 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); }
    for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * w; g.fillStyle = ['#ffffff', '#ffe98a', '#ffd3df'][i % 3]; for (let p = 0; p < 4; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.57) * 1.9 * k, y + Math.sin(p * 1.57) * 1.9 * k, 1.5 * k, 0, 7); g.fill(); } }
  }, { repeat: true });
  if (map) { map.repeat.set(size / GRASS, size / GRASS); material.map = map; } return material;
}

/** What a house's walls and roofs are painted with, over their colour: light above, darker at the foot, a little grain. */
export const wallPicture = () => picture(128, 256, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#ffffff'); s.addColorStop(.55, '#f4f1ec'); s.addColorStop(.88, '#d9d3c9'); s.addColorStop(1, '#b8b0a4'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  const rnd = random(5); for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .5 ? 'rgba(90,80,70,.05)' : 'rgba(255,255,255,.12)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 2); }
});

// Shadows that never move: painted on the ground, each ground layer under them, all that stands over them.
const shadowMaterial = map => Object.assign(new THREE.MeshBasicMaterial({ map, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), { name: 'Yoga2Shade' });
const shade = square => picture(128, 128, (g, w) => {
  const image = g.createImageData(w, w), soft = t => t * t * (3 - 2 * t);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const a = Math.abs(x / (w - 1) * 2 - 1), b = Math.abs(y / (w - 1) * 2 - 1), far = square ? Math.hypot(Math.max(0, a - .62), Math.max(0, b - .62)) / .38 : Math.hypot(a, b), k = soft(Math.max(0, Math.min(1, square ? 1 - far : 1.25 * (1 - far)))), i = (y * w + x) * 4; image.data[i] = 255 - 138 * k; image.data[i + 1] = 255 - 120 * k; image.data[i + 2] = 255 - 92 * k; image.data[i + 3] = 255; }
  g.putImageData(image, 0, 0);
}, { color: false });
export function shadeUnder() {
  const square = shade(true), round = shade(false); if (!square) return { house: () => null, trees: () => null, shared: [] };
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), forHouse = shadowMaterial(square), forTree = shadowMaterial(round);
  const put = m => { m.renderOrder = -700; m.name = 'Yoga2Shade'; m.raycast = () => {}; return m; }; // a tap goes through it
  return {
    shared: [flat, forHouse, square], // the houses are put up anew with each map; these stay
    /** Under a house w wide and d deep on its lot: to the side that the light does not come from. */
    house(w, d, { x, z }) { const m = put(new THREE.Mesh(flat, forHouse)); m.scale.set(w * 1.5, 1, d * 1.62); m.position.set(x + .45, .001, z - .55); return m; },
    /** One for each [x, z, radius]. */
    trees(places) { const m = new THREE.InstancedMesh(flat, forTree, places.length), o = new THREE.Object3D(); places.forEach(([x, z, r], i) => { o.position.set(x + r * .14, .001, z - r * .22); o.scale.set(r * 2.5, 1, r * 2.5); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); return put(m); },
  };
}

// Round the houses: a hedge behind each lot, flowers before its corners. Not where a door, the way to it or a lamp is.
const { w: W, d: D } = TOWN.building;
export const PLANTS = Object.freeze((() => {
  const bushes = [], flowers = [], rnd = random(23);
  for (const s of [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)]) { // both blocks' lots (issue 1070)
    // In the lot's own terms (x across its front, z out of its door), turned the way it faces (issue 1285: doors east or west).
    const put = (list, x, z, k) => { const p = onLot(s, x, z); list.push([p.x, p.z, k]); };
    for (let i = 0; i < 5; i++) put(bushes, (i - 2) * (W / 4.4) + (rnd() - .5) * .2, -(D / 2 + .42), .34 + rnd() * .16);
    for (const side of [-1, 1]) { put(bushes, side * (W / 2 + .38), -.9, .33 + rnd() * .12); for (let i = 0; i < 7; i++) put(flowers, side * (W / 2 - .35 + rnd() * .75), D / 2 + .35 + rnd() * .55, rnd()); }
  }
  return { bushes: Object.freeze(bushes.map(Object.freeze)), flowers: Object.freeze(flowers.map(Object.freeze)) };
})());
const FLOWER = [0xff6f91, 0xffc94d, 0xffffff, 0xb784e8, 0xff9a5c];
export function plant(world) {
  const o = new THREE.Object3D(), c = new THREE.Color(), many = (g, material, places, set) => { const m = new THREE.InstancedMesh(g, material, places.length); places.forEach((p, i) => { o.rotation.set(0, i * 2.4, 0); set(p, i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); world.add(m); return m; };
  const ball = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 2).scale(1, .85, 1).translate(x, y, z);
  many(mergeGeometries([ball(1, 0, .62, 0), ball(.72, .72, .45, .25), ball(.66, -.62, .42, -.3)]), treeSkin(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), 'leaves'), PLANTS.bushes, ([x, z, r], i, m) => { o.position.set(x, 0, z); o.scale.setScalar(r); m.setColorAt(i, c.setHex([0x5f9447, 0x73a852, 0x4f8544][i % 3])); });
  const petals = []; for (let i = 0; i < 5; i++) petals.push(new THREE.IcosahedronGeometry(.05, 0).scale(1, .5, 1).translate(Math.cos(i * 1.257) * .062, .2, Math.sin(i * 1.257) * .062));
  many(mergeGeometries(petals), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, flatShading: true }), PLANTS.flowers, ([x, z, k], i, m) => { o.position.set(x, 0, z); o.scale.setScalar(.85 + k * .6); m.setColorAt(i, c.setHex(FLOWER[i % 5])); });
  many(new THREE.ConeGeometry(.11, .2, 5).translate(0, .1, 0), new THREE.MeshStandardMaterial({ color: 0x5f9447, roughness: 1, flatShading: true }), PLANTS.flowers, ([x, z, k]) => { o.position.set(x, 0, z); o.scale.setScalar(.85 + k * .6); });
}

/** Trees of more than one shape: a pine in three storeys, a round tree of four balls. Their foot at y = 0. */
export const pineCrown = sides => mergeGeometries([[1, 1.35, 1.75], [.78, 1.2, 2.5], [.5, 1.05, 3.2]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, sides * 2).rotateY(y).translate(0, y, 0)));
export const roundCrown = detail => mergeVertices(mergeGeometries([[.95, 0, 2.2, 0], [.68, .62, 1.95, .2], [.62, -.58, 2.0, -.25], [.6, .05, 2.85, -.1]].map(([r, x, y, z]) => new THREE.IcosahedronGeometry(r, detail + 1).translate(x, y, z))));

/** The sky round the town, deeper blue above, pale at the horizon, with clouds; the sea's shallows. */
export function skyAndSea(world) {
  const dome = new THREE.SphereGeometry(330, 32, 18), p = dome.attributes.position, colors = new Float32Array(p.count * 3), low = new THREE.Color(0xe4f2f8), high = new THREE.Color(0x6fb4e6), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, Math.min(1, p.getY(i) / 330)); c.lerpColors(low, high, Math.pow(k, .6)).toArray(colors, i * 3); }
  dome.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); sky.renderOrder = -2000; sky.name = 'Yoga2Sky'; sky.raycast = () => {}; world.add(sky);
  const puff = mergeGeometries([[1, 0, 0, 0], [.72, 1.05, -.12, .1], [.66, -1.0, -.14, -.1], [.6, .45, .42, 0], [.42, -1.75, -.28, 0], [.44, 1.8, -.28, 0]].map(([r, x, y, z]) => new THREE.IcosahedronGeometry(r, 2).scale(1, .62, .8).translate(x, y, z)));
  const CLOUDS = 15, clouds = new THREE.InstancedMesh(puff, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .86, fog: false, toneMapped: false }), CLOUDS), o = new THREE.Object3D(), rnd = random(41);
  for (let i = 0; i < CLOUDS; i++) { const a = i / CLOUDS * Math.PI * 2 + rnd() * .3, far = 190 + rnd() * 60; o.position.set(Math.sin(a) * far, 52 + rnd() * 48, -Math.cos(a) * far); o.scale.setScalar(9 + rnd() * 9); o.rotation.y = -a; o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); }
  clouds.name = 'Yoga2Clouds'; clouds.raycast = () => {}; world.add(clouds);
}
/** The colours of the sea, from the sand out: what play-world.js lays on the ground there. */
export function seaStrip(deep) {
  const g = new THREE.PlaneGeometry(660, deep, 1, 12), p = g.attributes.position, out = new Float32Array(p.count * 3), near = new THREE.Color(0x9fe0dc), off = new THREE.Color(0x3f8fb0), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.lerpColors(near, off, Math.pow(Math.max(0, Math.min(1, .5 + p.getY(i) / deep)), .7)).toArray(out, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); return g;
}
export const SHALLOWS = 16, WATER = SHORE_Z - 7;
