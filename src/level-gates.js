// The buildings of one chapter on the 娛樂模式 map (a small town, levels/layout in level-layout.js):
// a house per level with its number and name over the door and on a board on the roof (read from
// the start view too), coloured by state (done / open / closed), a mark on the street where she
// must stand to go in, and a building for the next chapter. Cheap: shared geometry, one small
// canvas label per building.
import * as THREE from 'three';
import { TOWN } from './level-layout.js?v=0.15.0';

const COLOR = Object.freeze({
  done: { wall: 0xbfdcc4, roof: 0x4f7d5c, sign: 0x3f8f5a },
  open: { wall: 0xf3e2bd, roof: 0xb5553c, sign: 0xd8a23a },
  closed: { wall: 0xc4c4c4, roof: 0x7c7c7c, sign: 0x8c8c8c },
});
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
  const { w, d, h } = TOWN.building;
  const body = new THREE.BoxGeometry(w, h, d), roof = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + .2, 1.5, 4, 1);
  roof.rotateY(Math.PI / 4); roof.scale(1, 1, (d + .4) / (w + .4));
  const door = new THREE.PlaneGeometry(1.1, 2.1), sign = new THREE.PlaneGeometry(2.4, 1.2), pole = new THREE.CylinderGeometry(.05, .05, 1.2, 6);
  const mark = new THREE.RingGeometry(.5, .68, 28); mark.rotateX(-Math.PI / 2);
  const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: .7 }), poleMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: .9 });
  const owned = [];
  const clear = () => { for (const o of owned) o.dispose(); owned.length = 0; group.clear(); };
  // map: level-layout.js chapterMap(); each building's meshes carry userData.level (or .chapter).
  function show(map) {
    clear();
    const add = (spot, lines, state, data) => {
      const c = COLOR[state], house = new THREE.Group();
      house.position.set(spot.cx, 0, spot.cz); house.rotation.y = spot.heading;
      const wall = new THREE.MeshStandardMaterial({ color: c.wall, roughness: .85 }), tile = new THREE.MeshStandardMaterial({ color: c.roof, roughness: .8 });
      owned.push(wall, tile);
      const b = new THREE.Mesh(body, wall); b.position.y = h / 2; b.castShadow = b.receiveShadow = true;
      const r = new THREE.Mesh(roof, tile); r.position.y = h + .75; r.castShadow = true;
      const dr = new THREE.Mesh(door, doorMaterial); dr.position.set(0, 1.05, d / 2 + .01);
      const texture = label(lines, c.sign); if (texture) owned.push(texture);
      const face = new THREE.MeshBasicMaterial(texture ? { map: texture, side: THREE.DoubleSide } : { color: 0xf6f1e4, side: THREE.DoubleSide }); owned.push(face);
      const front = new THREE.Mesh(sign, face); front.position.set(0, 2.55, d / 2 + .02); front.scale.setScalar(.7);
      // On the roof, facing south (the camera's first view) whichever way the house faces.
      const top = new THREE.Group(); top.position.y = h + 1.4; top.rotation.y = -spot.heading;
      const p = new THREE.Mesh(pole, poleMaterial); p.position.y = .3; const board = new THREE.Mesh(sign, face); board.position.y = 1.2;
      top.add(p, board);
      house.add(b, r, dr, front, top);
      // Where she stands to go in: a ring on the street before the door.
      const ringMaterial = new THREE.MeshBasicMaterial({ color: c.sign, transparent: true, opacity: .85, depthWrite: false }); owned.push(ringMaterial);
      const ring = new THREE.Mesh(mark, ringMaterial); ring.position.set(spot.x, .012, spot.z);
      const placed = new THREE.Group(); placed.add(house, ring);
      placed.traverse(o => { o.userData = { ...data }; });
      placed.name = data.level ? `Yoga2Gate-${data.level}` : `Yoga2Door-${data.chapter}`;
      group.add(placed);
    };
    for (const gate of map.gates) add(gate.spot, [`第 ${gate.number} 關`, gate.name], gate.done ? 'done' : gate.open ? 'open' : 'closed', { level: gate.id, open: gate.open });
    if (map.door) add(map.door.spot, ['下一章', ''], map.door.open ? 'open' : 'closed', { chapter: map.door.chapter, open: map.door.open });
  }
  const pick = new THREE.Raycaster(), at = new THREE.Vector2();
  // A tap on the canvas (x, y in -1…1): the building under it, or null.
  function hit(x, y, camera) {
    at.set(x, y); pick.setFromCamera(at, camera);
    return pick.intersectObjects(group.children, true)[0]?.object.userData ?? null;
  }
  return { group, show, hit, dispose: () => { clear(); for (const g of [body, roof, door, sign, pole, mark]) g.dispose(); doorMaterial.dispose(); poleMaterial.dispose(); } };
}
