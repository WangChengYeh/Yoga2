// 娛樂模式: the open map around the mat. One grass plane, a few trees and stones so walking
// shows, and the four compass signs (北 into the screen at first). Cheap on purpose: shared
// geometries and materials, no textures but the four small sign labels.
import * as THREE from 'three';
import { LIMITS } from './coach-tools.js?v=0.14.4';

// Fixed places (metres; x east, z south), so the map looks the same every time.
// Nothing stands right behind the coach as the camera first sees her (north of the mat):
// that view stays open (behindClear). The 北 sign stands off to the side for the same reason.
export const behindClear = (x, z) => !(z < 0 && Math.abs(x) < 3 + .35 * -z);
export const TREES = [[-11, -9], [12, -12], [-12, 4], [11, 6], [-4, 13], [15, -3], [-16, -14], [4, 18], [-19, 10], [18, 15], [20, -18]];
export const STONES = [[5, -3], [-3, 3.5], [5, 5], [-6, -2], [8, -6], [-9, 8], [3, 10], [-9, -13]];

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
  const size = LIMITS.mapHalfM * 2 + 12;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color: 0x8fae78, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.004; ground.receiveShadow = true; ground.name = 'Yoga2PlayGround'; world.add(ground);
  // Paths: a cross through the mat along north–south and east–west.
  const pathMaterial = new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 1 });
  for (const [w, d] of [[1.2, size], [size, 1.2]]) {
    const path = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pathMaterial);
    path.rotation.x = -Math.PI / 2; path.position.y = -.002; path.receiveShadow = true; world.add(path);
  }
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
  for (const [text, x, z] of [['北', -14, -LIMITS.mapHalfM], ['南', 0, LIMITS.mapHalfM], ['東', LIMITS.mapHalfM, 0], ['西', -LIMITS.mapHalfM, 0]]) {
    const sign = new THREE.Group(); sign.name = `Yoga2Sign${text}`; sign.position.set(x, 0, z); sign.lookAt(0, 0, 0);
    const p = new THREE.Mesh(post, bark); p.position.y = .8;
    const map = signTexture(text);
    const b = new THREE.Mesh(board, new THREE.MeshBasicMaterial(map ? { map, side: THREE.DoubleSide } : { color: 0xf6f1e4, side: THREE.DoubleSide })); b.position.y = 1.9;
    sign.add(p, b); world.add(sign);
  }
  return world;
}
