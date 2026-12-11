// 娛樂模式: the open map around the mat. One grass plane, a few trees and stones so walking
// shows, and the four compass signs (北 into the screen at first). Cheap on purpose: shared
// geometries and materials, no textures but the four small sign labels.
import * as THREE from 'three';
import { LIMITS } from './coach-tools.js?v=0.15.22';
import { TOWN, SHORE_Z } from './level-layout.js?v=0.15.22';
import { addDecor } from './play-decor.js?v=0.15.22';

// Fixed places (metres; x east, z south), so the map looks the same every time.
// Trees and stones stand right behind the coach as the camera first sees her (north of the
// mat) nowhere (behindClear), and off the town's roads and lots (level-layout.js TOWN); the
// town itself lies north, up the avenue, which stays open.
export const behindClear = (x, z) => !(z < 0 && Math.abs(x) < 3 + .35 * -z);
export const TREES = [[-9, 6], [10, 5], [-15, 10], [16, 12], [-4, 13], [5, 17], [-20, 4], [21, 3], [-21, -5], [21, -12], [-21, -14], [21, -24]];
export const STONES = [[5, 3], [-3, 3.5], [8, 7], [-7, 2], [-11, 9], [3, 10], [-18, -2], [18, -3]];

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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x8fae78, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.004; ground.receiveShadow = true; ground.name = 'Yoga2PlayGround'; world.add(ground);
  // The town's ways are for walking (the person, 2026-12-12: 「地圖要是人走的，人行步道」): the avenue
  // from the mat north and the streets across it are paved walkways, warm brick, no car lanes; a
  // row of paving joints across them shows the walking.
  const road = new THREE.MeshStandardMaterial({ color: 0xc9a487, roughness: 1 }), line = new THREE.MeshBasicMaterial({ color: 0xb48d70 });
  const far = TOWN.streets.at(-1) - TOWN.road / 2, strip = (x, z, w, d, material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; world.add(m);
  };
  strip(0, far / 2 + .3, TOWN.road, -far + .6, road, -.002);
  for (const z of TOWN.streets) {
    strip(0, z, TOWN.halfStreet * 2, TOWN.road, road, -.0018);
    if (!lowPower) for (let x = -TOWN.halfStreet + .6; x < TOWN.halfStreet; x += 1.2) if (Math.abs(x) > TOWN.road / 2 + .1) strip(x, z, .05, TOWN.road, line, -.001);
  }
  if (!lowPower) for (let z = -.9; z > far + .3; z -= 1.2) if (!TOWN.streets.some(s => Math.abs(z - s) < TOWN.road / 2 + .1)) strip(0, z, TOWN.road, .05, line, -.001);
  // The town is on the sea (the person, 2026-12-12): sand behind the seafront row, then the sea to the
  // horizon, north (up the screen on the map). Flat planes, no waves: cheap on every phone.
  const shore = SHORE_Z, sandDeep = 7;
  strip(0, shore - sandDeep / 2, 400, sandDeep, new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 1 }), -.0026);
  strip(0, shore - sandDeep - 100, 400, 200, new THREE.MeshStandardMaterial({ color: 0x3f8fb0, roughness: .35, metalness: .05 }), -.0024);
  strip(0, shore - sandDeep - .25, 400, .5, new THREE.MeshBasicMaterial({ color: 0xf4f7f6 }), -.0022);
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
