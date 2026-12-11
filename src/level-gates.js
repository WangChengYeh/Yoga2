// The gates of one chapter on the 娛樂模式 map: an arch per level with its number and name,
// coloured by state (done / open / closed), and the door to the next chapter. Cheap: shared
// geometry, one small canvas label per gate. Places come from levels/layout.js.
import * as THREE from 'three';

const COLOR = Object.freeze({ done: 0x3f8f5a, open: 0xd8a23a, closed: 0x8c8c8c });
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
  const post = new THREE.BoxGeometry(.14, 2.4, .14), beam = new THREE.BoxGeometry(1.9, .16, .16), board = new THREE.PlaneGeometry(1.3, .65);
  const owned = [];
  const clear = () => { for (const o of owned) o.dispose(); owned.length = 0; group.clear(); };
  // map: levels/layout.js chapterMap(); each gate's meshes carry userData.level (or .chapter for the door).
  function show(map) {
    clear();
    const add = (spot, lines, state, data) => {
      const gate = new THREE.Group(); gate.position.set(spot.x, 0, spot.z); gate.rotation.y = spot.heading;
      const wood = new THREE.MeshStandardMaterial({ color: COLOR[state], roughness: .8 }); owned.push(wood);
      for (const x of [-.85, .85]) { const p = new THREE.Mesh(post, wood); p.position.set(x, 1.2, 0); p.castShadow = true; gate.add(p); }
      const b = new THREE.Mesh(beam, wood); b.position.y = 2.4; gate.add(b);
      const texture = label(lines, COLOR[state]); if (texture) owned.push(texture);
      const sign = new THREE.MeshBasicMaterial(texture ? { map: texture, side: THREE.DoubleSide } : { color: 0xf6f1e4, side: THREE.DoubleSide }); owned.push(sign);
      const s = new THREE.Mesh(board, sign); s.position.y = 2.95; gate.add(s);
      gate.traverse(o => { o.userData = { ...data }; });
      gate.name = data.level ? `Yoga2Gate-${data.level}` : `Yoga2Door-${data.chapter}`;
      group.add(gate);
    };
    for (const gate of map.gates) add(gate.spot, [`第 ${gate.number} 關`, gate.name], gate.done ? 'done' : gate.open ? 'open' : 'closed', { level: gate.id, open: gate.open });
    if (map.door) add(map.door.spot, ['下一章', ''], map.door.open ? 'open' : 'closed', { chapter: map.door.chapter, open: map.door.open });
  }
  const pick = new THREE.Raycaster(), at = new THREE.Vector2();
  // A tap on the canvas (x, y in -1…1): the gate or door under it, or null.
  function hit(x, y, camera) {
    at.set(x, y); pick.setFromCamera(at, camera);
    return pick.intersectObjects(group.children, true)[0]?.object.userData ?? null;
  }
  return { group, show, hit, dispose: () => { clear(); post.dispose(); beam.dispose(); board.dispose(); } };
}
