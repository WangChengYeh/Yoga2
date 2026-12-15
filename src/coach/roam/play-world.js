// 娛樂模式: the open map around the mat. One grass plane, a few trees and stones so walking
// shows, and the four compass signs (北 into the screen at first). Cheap on purpose: shared
// geometries and materials, no textures but the four small sign labels.
import * as THREE from 'three';
import { LIMITS } from '../talk/coach-tools.js?v=0.17.78';
import { TOWN, SHORE_Z } from './level-layout.js?v=0.17.78';
import { addDecor } from './play-decor.js?v=0.17.78';

// Fixed places (metres; x east, z south), so the map looks the same every time.
// Trees and stones stand right behind the coach as the camera first sees her (north of the
// mat) nowhere (behindClear), and off the town's roads and lots (level-layout.js TOWN); the
// town itself lies north, up the avenue, which stays open.
export const behindClear = (x, z) => !(z < 0 && Math.abs(x) < 3 + .35 * -z);
export const TREES = [[-9, 6], [10, 5], [-15, 10], [16, 12], [-4, 13], [5, 17], [-20, 4], [21, 3], [-21, -5], [21, -12], [-21, -14], [21, -24]];
export const STONES = [[5, 3], [-3, 3.5], [8, 7], [-7, 2], [-11, 9], [3, 10], [-18, -2], [18, -3]];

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

// The turning places lie on the streets' layer (the same asphalt; the rim off the street, where nothing else lies).
const TURN_Y = -.016;
export function createPlayWorld({ lowPower = false } = {}) {
  const world = new THREE.Group(); world.name = 'Yoga2PlayWorld'; world.visible = false;
  // The grass runs far past the town, so the map view shows ground up to the top of the screen.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x8fae78, roughness: 1 }));
  // Issue 619 (「在街道螢幕會閃」): the ground's layers (grass, sand, sea, the walkways) lay 0.2–2 mm apart. From the
  // map's camera (near plane 0.1 m, far 400 m) the depth buffer tells apart about 1.5 mm at 50 m, so the layers
  // took turns on the screen as the camera moved. They are 4–8 mm apart now (no one sees a centimetre of ground).
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.04; ground.receiveShadow = true; ground.name = 'Yoga2PlayGround'; world.add(ground);
  // The avenue from the mat north is a paved walkway, warm brick (the person, 2026-12-12: 「地圖要是人走的，
  // 人行步道」). The streets across it are roads, two lanes (the person, 2026-12-15: 「做一台車子，把街道擴張到
  // 可以來回」): asphalt, a dashed middle line, a crosswalk where the avenue crosses; a car goes up and back
  // on the near street (play-car.js).
  const paving = paverTexture(lowPower ? 256 : 512);
  const road = new THREE.MeshStandardMaterial({ color: paving ? 0xffffff : 0xc9a487, map: paving, roughness: .95 });
  const curb = new THREE.MeshStandardMaterial({ color: 0xe9e2d4, roughness: .9 });
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: .9 });
  const paint = new THREE.MeshBasicMaterial({ color: 0xf2efe6 });
  const far = TOWN.streets.at(-1) - TOWN.street / 2, strip = (x, z, w, d, material, y) => {
    const geometry = new THREE.PlaneGeometry(w, d);
    // UVs in metres over PAVE, so every walkway shows bricks of the same size.
    if (material === road) { const uv = geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - .5) * Math.abs(w) / PAVE + x / PAVE, (uv.getY(i) - .5) * Math.abs(d) / PAVE - z / PAVE); }
    const m = new THREE.Mesh(geometry, material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; world.add(m);
  };
  // A low stone curb along each side of a walkway, open where two walkways meet.
  const curbLine = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < .2) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? .14 : len, .05, x0 === x1 ? len : .14), curb);
    m.position.set((x0 + x1) / 2, .02, (z0 + z1) / 2); m.receiveShadow = true; world.add(m);
  };
  const half = TOWN.road / 2, edge = half + .07, streetHalf = TOWN.street / 2, streets = [...TOWN.streets].sort((p, q) => q - p);
  strip(0, far / 2 + .3, TOWN.road, -far + .6, road, -.02);
  // The near street's round turning places, with a light edge.
  for (const x of [-TOWN.halfStreet, TOWN.halfStreet]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(TOWN.turn, lowPower ? 24 : 48), asphalt), rim = new THREE.Mesh(new THREE.RingGeometry(TOWN.turn, TOWN.turn + .14, lowPower ? 24 : 48), curb);
    for (const [m, y] of [[disc, TURN_Y], [rim, TURN_Y]]) { m.rotation.x = -Math.PI / 2; m.position.set(x, y, TOWN.streets[0]); m.receiveShadow = true; world.add(m); }
  }
  for (const z of TOWN.streets) {
    strip(0, z, TOWN.halfStreet * 2, TOWN.street, asphalt, -.016);
    // The middle line, dashed, broken at the crosswalk; the crosswalk: white bars the avenue's width.
    for (let x = -TOWN.halfStreet + .8; x < TOWN.halfStreet - .8; x += 2.4) if (Math.abs(x) > half + .9) strip(x, z, 1.2, .12, paint, -.012);
    for (let k = 0, n = Math.floor(TOWN.street / .7); k < n; k++) strip(0, z - streetHalf + .35 + k * (TOWN.street - .7) / Math.max(1, n - 1), TOWN.road, .35, paint, -.008);
  }
  if (!lowPower) {
    // The avenue, from the mat north: its two sides, broken at each street.
    let from = .3;
    for (const z of streets) { for (const s of [-1, 1]) curbLine(s * edge, from, s * edge, z + streetHalf); from = z - streetHalf; }
    for (const s of [-1, 1]) curbLine(s * edge, from, s * edge, far + .3);
    // The streets: both sides, broken at the avenue.
    for (const z of TOWN.streets) for (const sz of [-1, 1]) { const e = streetHalf + .07, end = z === TOWN.streets[0] ? TOWN.turnFrom : TOWN.halfStreet; curbLine(-end, z + sz * e, -half, z + sz * e); curbLine(half, z + sz * e, end, z + sz * e); }
  }
  // The town is on the sea (the person, 2026-12-12): sand behind the seafront row, then the sea to the
  // horizon, north (up the screen on the map). Flat planes, no waves: cheap on every phone.
  const shore = SHORE_Z, sandDeep = 7;
  strip(0, shore - sandDeep / 2, 400, sandDeep, new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 1 }), -.032);
  strip(0, shore - sandDeep - 100, 400, 200, new THREE.MeshStandardMaterial({ color: 0x3f8fb0, roughness: .35, metalness: .05 }), -.028);
  strip(0, shore - sandDeep - .25, 400, .5, new THREE.MeshBasicMaterial({ color: 0xf4f7f6 }), -.024);
  if (!lowPower) strip(0, shore - sandDeep - 1.4, 400, .25, new THREE.MeshBasicMaterial({ color: 0xcfe6ea }), -.0022);
  const trunk = new THREE.CylinderGeometry(.12, .16, 1.4, 6), crown = new THREE.ConeGeometry(1, 2.4, lowPower ? 6 : 9);
  const bark = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 1 }), leaves = new THREE.MeshStandardMaterial({ color: 0x4f7d4c, roughness: .9 });
  for (const [x, z] of TREES) {
    const tree = new THREE.Group(); tree.position.set(x, 0, z);
    const t = new THREE.Mesh(trunk, bark); t.position.y = .7; const c = new THREE.Mesh(crown, leaves); c.position.y = 2.4;
    t.castShadow = c.castShadow = !lowPower; tree.add(t, c); world.add(tree);
  }
  const stone = new THREE.DodecahedronGeometry(.35, 0), rock = new THREE.MeshStandardMaterial({ color: 0xa8a396, roughness: 1 });
  for (const [x, z] of STONES) { const s = new THREE.Mesh(stone, rock); s.position.set(x, .12, z); s.scale.set(1, .5, 1); s.castShadow = !lowPower; s.receiveShadow = true; world.add(s); }
  // Compass signs at the map's edge, facing the mat.
  const post = new THREE.CylinderGeometry(.06, .06, 1.6, 6), board = new THREE.PlaneGeometry(1.1, 1.1);
  for (const [text, x, z] of [['北', -21, -22], ['南', 0, LIMITS.mapHalfM], ['東', LIMITS.mapHalfM, 0], ['西', -LIMITS.mapHalfM, 0]]) {
    const sign = new THREE.Group(); sign.name = `Yoga2Sign${text}`; sign.position.set(x, 0, z); sign.lookAt(0, 0, 0);
    const p = new THREE.Mesh(post, bark); p.position.y = .8;
    const map = signTexture(text);
    const face = new THREE.MeshBasicMaterial(map ? { map } : { color: 0xf6f1e4 });
    const b = new THREE.Mesh(board, face); b.position.y = 1.9;
    const back = new THREE.Mesh(board, face); back.position.set(0, 1.9, -.01); back.rotation.y = Math.PI;
    sign.add(p, b, back); world.add(sign);
  }
  addDecor(world, { lowPower });
  return world;
}
