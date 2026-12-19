// 娛樂模式: the open map around the mat. One grass plane, a few trees and stones so walking
// shows, and the four compass signs (北 into the screen at first). Cheap on purpose: shared
// geometries and materials, no textures but the four small sign labels.
import * as THREE from 'three';
import { TOWN, SHORE_Z, BLOCKS } from './level-layout.js?v=0.18.116';
import { ROAD, WALK, roadAt, roadLength } from './road.js?v=0.18.116';
import { createHillRoad } from './hill-road.js?v=0.18.116';
import { createMountains, sideOf } from './mountains.js?v=0.18.116';
import { HILL } from './hill.js?v=0.18.116';
import { grassOn, shadeUnder, plant, pineCrown, skyAndSea, seaStrip, SHALLOWS, WATER } from './town-look.js?v=0.18.116';
import { createGarden, BLOSSOMS } from './town-garden.js?v=0.18.116';
import { addDecor, ROUND_TREES, LAMPS, PALMS } from './play-decor.js?v=0.18.116';
import { treeSkin } from './tree-look.js?v=0.18.116';

// Fixed places (metres; x east, z south), so the map looks the same every time.
// Trees and stones stand right behind the coach as the camera first sees her (north of the
// mat) nowhere (behindClear), and off the town's roads and lots (level-layout.js TOWN); the
// town itself lies north, up the avenue, which stays open.
export const behindClear = (x, z) => !(z < 0 && Math.abs(x) < 3 + .35 * -z);
export const TREES = [[-16.8, -1.5], [16.8, -1.8], [-16.9, -17.4], [16.9, -17], [-16.8, -31], [16, -33.2]];
export const STONES = [[-14.6, .6], [13.8, .7], [-16.2, -21.6], [16.4, -12], [-18.8, -15], [16, -29.8]]; // none on the streets that run on west (issue 1070)

// The walkways' paving (the person, 2026-12-12: 「街道面太素了，可以rendering?」): warm clay bricks in
// a running bond, each a little lighter or darker, with mortar joints and a soft shade on the lower
// edge, drawn once in a canvas (no download). One tile is PAVE metres; the strips' UVs are in metres.
const PAVE = 2.4;
function paverTexture(size) {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas?.getContext) return null;
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'), rows = 16, cols = 8, h = size / rows, w = size / cols, j = Math.max(1, size / 256);
  g.fillStyle = '#b8957a'; g.fillRect(0, 0, size, size);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tones = [[201, 156, 122], [190, 140, 108], [210, 168, 134], [184, 132, 103], [198, 150, 118], [214, 176, 142]];
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
    const x = c * w + (r % 2 ? w / 2 : 0), y = r * h, t = tones[Math.floor(rnd() * tones.length)], k = 0.94 + rnd() * 0.12;
    g.fillStyle = `rgb(${t.map(v => Math.min(255, Math.round(v * k))).join(',')})`;
    g.fillRect(x + j, y + j, w - 2 * j, h - 2 * j);
    g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + j, y + j, w - 2 * j, 2 * j);       // light top edge
    g.fillStyle = 'rgba(80,45,25,0.16)'; g.fillRect(x + j, y + h - 3 * j, w - 2 * j, 2 * j);  // shade on the lower edge
    for (let n = 0; n < 6; n++) { g.fillStyle = `rgba(${rnd() < .5 ? '90,55,35' : '240,220,200'},0.08)`; g.fillRect(x + rnd() * w, y + rnd() * h, 2 * j, 2 * j); }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
  return texture;
}

function signTexture(text) {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas?.getContext) return null;
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2f5d4a'; g.font = 'bold 88px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 70);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createPlayWorld({ lowPower = false } = {}) {
  const world = new THREE.Group(); world.name = 'Yoga2PlayWorld'; world.visible = false;
  // The grass runs far past the town, so the map view shows ground up to the top of the screen.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(660, 660), grassOn(new THREE.MeshStandardMaterial({ color: 0x8fae78, roughness: 1 }), 660, lowPower)); // as far as the sky (town-look.js)
  // Issue 619 (「在街道螢幕會閃」): the ground's layers (grass, sand, sea, the walkways) lay 0.2–2 mm apart. From the
  // map's camera (near plane 0.1 m, far 400 m) the depth buffer tells apart about 1.5 mm at 50 m, so the layers
  // took turns on the screen as the camera moved. 4–8 mm apart was still not enough from far off (issue 804, 「畫面閃爍」). So their order is no
  // longer a matter of depth: the grass first, then each layer painted over the one before, lowest first; only the grass is in the depth buffer, for all that stands on it.
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.04; ground.receiveShadow = true; ground.name = 'Yoga2PlayGround'; ground.renderOrder = -1000; world.add(ground);
  // Every way is paved in warm red brick, a walkway (the person, 2026-12-12: 「地圖要是人走的，人行步道」;
  // 2026-12-15: 「不要柏油，全部都要紅磚步道」): the avenue from the mat north, and the streets across it
  // (「把街道擴張到可以來回」). No lines painted on them. The car has its own asphalt road round the city.
  const paving = paverTexture(lowPower ? 256 : 512);
  const road = new THREE.MeshStandardMaterial({ color: paving ? 0xffffff : 0xc9a487, map: paving, roughness: .95 });
  const curb = new THREE.MeshStandardMaterial({ color: 0xe9e2d4, roughness: .9 });
  const layer = (m, y) => { m.position.y = y; m.receiveShadow = true; m.material.depthTest = m.material.depthWrite = false; m.renderOrder = -900 + y * 1000; m.name = 'Yoga2GroundLayer'; world.add(m); };
  const far = TOWN.streets.at(-1) - TOWN.street / 2, strip = (x, z, w, d, material, y) => {
    const geometry = new THREE.PlaneGeometry(w, d);
    // UVs in metres over PAVE, so every walkway shows bricks of the same size.
    if (material === road) { const uv = geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - .5) * Math.abs(w) / PAVE + x / PAVE, (uv.getY(i) - .5) * Math.abs(d) / PAVE - z / PAVE); }
    const m = new THREE.Mesh(geometry, material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); layer(m, y);
  };
  // A low stone curb along each side of a walkway, open where two walkways meet.
  const curbLine = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < .2) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? .14 : len, .05, x0 === x1 ? len : .14), curb);
    m.position.set((x0 + x1) / 2, .02, (z0 + z1) / 2); m.receiveShadow = true; world.add(m);
  };
  const half = TOWN.road / 2, edge = half + .07, streetHalf = TOWN.street / 2, streets = [...TOWN.streets].sort((p, q) => q - p);
  for (const b of BLOCKS) strip(b, far / 2 + .3, TOWN.road, -far + .6, road, -.02); // each block's avenue (issue 1070)
  // The car's road (road.js, issue 846), round the city: asphalt with a round end at the sea, a light line along each edge, a dashed one in the middle.
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x55595e, roughness: .9 }), paint = new THREE.MeshBasicMaterial({ color: 0xf1eee6 });
  const band = (pieces, material, y) => { // pieces: [from, to (metres along), the two edges (metres outside the middle)]
    const at = [], put = (...p) => { for (const [x, z] of p) at.push(x, 0, z); };
    const quad = (a, b, c, d) => put(a, c, b, b, c, d);
    for (const [from, to, inner, outer] of pieces) { const n = Math.max(1, Math.ceil((to - from) / 1.2)), point = (i, out) => { const p = roadAt(from + (to - from) * i / n, 0); return [p.x - out * Math.cos(p.heading), p.z + out * Math.sin(p.heading)]; };
      for (let i = 0; i < n; i++) quad(point(i, inner), point(i + 1, inner), point(i, outer), point(i + 1, outer)); }
    return { mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); layer(new THREE.Mesh(g, material), y); },
      end(x, r0, r1) { const n = 18, p = (i, r) => { const a = Math.PI * i / n; return [x + r * Math.cos(a), ROAD.end - r * Math.sin(a)]; }; for (let i = 0; i < n; i++) quad(p(i, r0), p(i + 1, r0), p(i, r1), p(i + 1, r1)); return this; } };
  };
  const LONG = roadLength(), side = ROAD.width / 2, line = side - .25, dashes = [];
  for (let d = 1.5; d < LONG; d += 4) dashes.push([d, Math.min(LONG, d + 2), -.07, .07]);
  band([[0, LONG, -side, side]], asphalt, -.012).end(-ROAD.west, 0, side).end(ROAD.x, 0, side).mesh();
  band([[0, LONG, line - .07, line + .07], [0, LONG, -line - .07, -line + .07], ...dashes], paint, -.008).end(-ROAD.west, line - .07, line + .07).end(ROAD.x, line - .07, line + .07).mesh();
  const west = TOWN.left - TOWN.halfStreet; // the streets run on from the town through the block west of it (issue 1070)
  for (const z of TOWN.streets) strip((west + TOWN.halfStreet) / 2, z, TOWN.halfStreet - west, TOWN.street, road, -.016);
  if (!lowPower) {
    // The avenue, from the mat north: its two sides, broken at each street.
    for (const b of BLOCKS) {
      let from = .3;
      for (const z of streets) { for (const s of [-1, 1]) curbLine(b + s * edge, from, b + s * edge, z + streetHalf); from = z - streetHalf; }
      for (const s of [-1, 1]) curbLine(b + s * edge, from, b + s * edge, far + .3);
    }
    // The streets: both sides, broken at the avenue.
    const breaks = [...BLOCKS].sort((p, q) => p - q);
    for (const z of TOWN.streets) for (const sz of [-1, 1]) { const e = streetHalf + .07; let from = west; for (const b of breaks) { curbLine(from, z + sz * e, b - half, z + sz * e); from = b + half; } curbLine(from, z + sz * e, TOWN.halfStreet, z + sz * e); }
  }
  // The town is on the sea (the person, 2026-12-12): sand behind the seafront row, then the sea to the
  // horizon, north (up the screen on the map). Flat planes, no waves: cheap on every phone.
  const shore = SHORE_Z, sandDeep = 7;
  strip(0, shore - sandDeep / 2, 660, sandDeep, new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 1 }), -.032);
  strip(0, shore - sandDeep - 150, 660, 300, new THREE.MeshStandardMaterial({ color: 0x3f8fb0, roughness: .35, metalness: .05 }), -.028);
  strip(0, shore - sandDeep - .25, 660, .5, new THREE.MeshBasicMaterial({ color: 0xf4f7f6 }), -.024);
  { const m = new THREE.Mesh(seaStrip(SHALLOWS), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .05 })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0, WATER - SHALLOWS / 2); layer(m, -.026); }
  if (!lowPower) strip(0, shore - sandDeep - 1.4, 660, .25, new THREE.MeshBasicMaterial({ color: 0xcfe6ea }), -.0022);
  const trunk = new THREE.CylinderGeometry(.12, .16, 1.4, 6), crown = pineCrown(lowPower ? 6 : 9);
  const bark = treeSkin(new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 1 }), 'bark'), leaves = treeSkin(new THREE.MeshStandardMaterial({ color: 0x4f7d4c, roughness: .9 }), 'leaves');
  for (const [x, z] of TREES) {
    const tree = new THREE.Group(); tree.position.set(x, 0, z);
    const t = new THREE.Mesh(trunk, bark); t.position.y = .7; const c = new THREE.Mesh(crown, leaves);
    t.castShadow = c.castShadow = !lowPower; tree.add(t, c); world.add(tree);
  }
  const stone = new THREE.DodecahedronGeometry(.35, 0), rock = new THREE.MeshStandardMaterial({ color: 0xa8a396, roughness: 1 });
  for (const [x, z] of STONES) { const s = new THREE.Mesh(stone, rock); s.position.set(x, .12, z); s.scale.set(1, .5, 1); s.castShadow = !lowPower; s.receiveShadow = true; world.add(s); }
  // Compass signs at the map's edge, facing the mat.
  const post = new THREE.CylinderGeometry(.06, .06, 1.6, 6), board = new THREE.PlaneGeometry(1.1, 1.1);
  for (const [text, x, z] of [['北', -17.2, -34], ['南', 0, WALK.south + .75], ['東', WALK.x + .75, 0], ['西', -WALK.west - .75, 0]]) {
    const sign = new THREE.Group(); sign.name = `Yoga2Sign${text}`; sign.position.set(x, 0, z); sign.lookAt(0, 0, 0);
    const p = new THREE.Mesh(post, bark); p.position.y = .8;
    const map = signTexture(text);
    const face = new THREE.MeshBasicMaterial(map ? { map } : { color: 0xf6f1e4 });
    const b = new THREE.Mesh(board, face); b.position.y = 1.9;
    const back = new THREE.Mesh(board, face); back.position.set(0, 1.9, -.01); back.rotation.y = Math.PI;
    sign.add(p, b, back); world.add(sign);
  }
  const mountains = createMountains({ lowPower }); world.add(mountains, mountains.userData.alongSide(createHillRoad({ lowPower }), sideOf(HILL.island.x, HILL.island.z))); // the road up the hill goes with its side (issue 1159)
  addDecor(world, { lowPower });
  skyAndSea(world); if (!lowPower) plant(world); const garden = createGarden(world, { layer, lowPower }); world.userData.update = garden.update; // what moves by itself (play-mode.js)
  const under = shadeUnder().trees([...TREES.map(([x, z]) => [x, z, 1.15]), ...ROUND_TREES.map(([x, z]) => [x, z, 1.35]), ...PALMS.map(([x, z]) => [x, z, 1.4]), ...LAMPS.map(([x, z]) => [x, z, .3]), ...BLOSSOMS.map(([x, z, s]) => [x, z, 1.3 * s])]); if (under) world.add(under);
  return world;
}
