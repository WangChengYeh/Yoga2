// The buildings of one chapter on the 娛樂模式 map (a small town, level-layout.js): a building per
// level shaped after its venue (level-buildings.js), its number and name over the door and on a
// board on the roof (read from the start view too), the state (done / open / closed) on the signs
// and the ring on the street where she must stand to go in, and a building for the next chapter.
import * as THREE from 'three';
import { buildingFor } from './level-buildings.js?v=0.15.0';

// The state shows on the signs and the ring; a closed level's building is grey.
const COLOR = Object.freeze({ done: { sign: 0x3f8f5a }, open: { sign: 0xd8a23a }, closed: { sign: 0x8c8c8c } });
function label(lines, color) {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas?.getContext) return null;
  canvas.width = 256; canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = `#${color.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 256, 14);
  g.fillStyle = '#23302a'; g.textAlign = 'center';
  g.font = 'bold 52px sans-serif'; g.fillText(lines[0], 128, 70);
  g.font = '30px sans-serif'; g.fillText(lines[1] || '', 128, 112);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createGates() {
  const group = new THREE.Group(); group.name = 'Yoga2LevelGates';
  const sign = new THREE.PlaneGeometry(2.4, 1.2), pole = new THREE.CylinderGeometry(.05, .05, 1.2, 6);
  const mark = new THREE.RingGeometry(.5, .68, 28); mark.rotateX(-Math.PI / 2);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: .9 });
  const shared = new Set([sign, pole, mark, poleMaterial]);
  // Frees every building's own geometry, materials and labels.
  function clear() {
    const free = new Set();
    group.traverse(o => { if (o.geometry && !shared.has(o.geometry)) free.add(o.geometry); for (const m of [o.material].flat()) if (m && !shared.has(m)) { free.add(m); if (m.map) free.add(m.map); } });
    for (const x of free) x.dispose();
    group.clear();
  }
  // map: level-layout.js chapterMap(); each building's meshes carry userData.level (or .chapter).
  function show(map) {
    clear();
    const add = (spot, lines, state, venue, data) => {
      const c = COLOR[state], house = new THREE.Group();
      house.position.set(spot.cx, 0, spot.cz); house.rotation.y = spot.heading;
      // Closed: the venue's shape in greys.
      const paint = (color, { opacity, emissive, side } = {}) => {
        if (state === 'closed') { const v = new THREE.Color(color), k = (v.r + v.g + v.b) / 3 * .8 + .1; color = new THREE.Color(k, k, k); emissive = undefined; }
        return new THREE.MeshStandardMaterial({ color, roughness: .8, ...(opacity != null ? { transparent: true, opacity } : {}), ...(emissive != null ? { emissive, emissiveIntensity: .8 } : {}), ...(side != null ? { side } : {}) });
      };
      const look = buildingFor(venue, paint);
      house.add(look.group);
      const texture = label(lines, c.sign);
      const face = new THREE.MeshBasicMaterial(texture ? { map: texture, side: THREE.DoubleSide } : { color: 0xf6f1e4, side: THREE.DoubleSide });
      const front = new THREE.Mesh(sign, face); front.position.set(look.doorX || 0, look.sign, look.doorZ + .02); front.scale.setScalar(.6);
      // On the roof, facing south (the camera's first view) whichever way the house faces.
      const top = new THREE.Group(); top.position.y = look.top; top.rotation.y = -spot.heading;
      const p = new THREE.Mesh(pole, poleMaterial); p.position.y = .3; const board = new THREE.Mesh(sign, face); board.position.y = 1.2;
      top.add(p, board);
      house.add(front, top);
      // Where she stands to go in: a ring on the street before the door.
      const ring = new THREE.Mesh(mark, new THREE.MeshBasicMaterial({ color: c.sign, transparent: true, opacity: .85, depthWrite: false })); ring.position.set(spot.x, .012, spot.z);
      const placed = new THREE.Group(); placed.add(house, ring);
      placed.traverse(o => { o.userData = { ...data }; });
      placed.name = data.level ? `Yoga2Gate-${data.level}` : `Yoga2Door-${data.chapter}`;
      group.add(placed);
    };
    for (const gate of map.gates) add(gate.spot, [`第 ${gate.number} 關`, gate.name], gate.done ? 'done' : gate.open ? 'open' : 'closed', gate.venue, { level: gate.id, open: gate.open });
    if (map.door) add(map.door.spot, ['下一章', ''], map.door.open ? 'open' : 'closed', 'house', { chapter: map.door.chapter, open: map.door.open });
  }
  const pick = new THREE.Raycaster(), at = new THREE.Vector2();
  // A tap on the canvas (x, y in -1…1): the building under it, or null.
  function hit(x, y, camera) {
    at.set(x, y); pick.setFromCamera(at, camera);
    return pick.intersectObjects(group.children, true)[0]?.object.userData ?? null;
  }
  return { group, show, hit, dispose: () => { clear(); for (const x of shared) x.dispose(); } };
}
