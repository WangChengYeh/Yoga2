// The buildings of one chapter on the 娛樂模式 map (a small town, level-layout.js): a building per
// level shaped after its venue (level-buildings.js), its number and name over the door and on a
// board on the roof (read from the start view too), the state (done / open / closed) on the signs
// and the ring on the street where she must stand to go in, and a building for the next chapter.
import * as THREE from 'three';
import { buildingFor } from './level-buildings.js?v=0.16.11';

// The state shows on the signs and the ring; a closed level's building is grey.
const COLOR = Object.freeze({ done: { sign: 0x3f8f5a }, open: { sign: 0xd8a23a }, closed: { sign: 0x8c8c8c } });
function label(lines, color) {
  const canvas = globalThis.document?.createElement('canvas');
  if (!canvas?.getContext) return null;
  // Twice the pixels it had and the name bold and as big as fits (issue 208: 「門口的名字不清楚」).
  canvas.width = 512; canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = `#${color.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 512, 26);
  g.fillStyle = '#23302a'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = 'bold 96px sans-serif'; g.fillText(lines[0], 256, 132);
  const name = lines[1] || '';
  let size = 72; g.font = `bold ${size}px sans-serif`;
  while (size > 40 && g.measureText(name).width > 480) { size -= 4; g.font = `bold ${size}px sans-serif`; }
  g.fillText(name, 256, 224);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Inside each venue, as seen through its open door: back wall, floor, one thing on the floor.
const ROOM = Object.freeze({ hall: ['#f3e3c3', '#c89a64', '#3f8f7a'], house: ['#f1dcbc', '#a87850', '#7a8fb0'], shore: ['#bfe3f0', '#e9d7a6', '#e85d5d'], arena: ['#d4ecf6', '#5fa35a', '#ffffff'], gym: ['#d8dde4', '#4a4f58', '#2a6fd0'], street: ['#f0b070', '#6a5a50', '#d63a2f'], ring: ['#d9c8ef', '#3a2f4a', '#f2c14e'] });
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = v => Math.round(v * k); return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`; };

// The door sign's place: its foot just over the lintel, its face in front of every part of the
// house it would stand behind.
const SIGN_SCALE = .7, SIGN_W = 2.4 * SIGN_SCALE, SIGN_H = 1.2 * SIGN_SCALE;
export function signSpot(look) {
  const x = look.doorX || 0, y = (look.doorH || 2.1) + .24 + SIGN_H / 2;
  let z = look.doorZ + .12;
  const box = new THREE.Box3();
  look.group.updateMatrixWorld(true);
  look.group.traverse(o => {
    if (!o.isMesh) return;
    box.setFromObject(o);
    const overlaps = box.max.y > y - SIGN_H / 2 && box.min.y < y + SIGN_H / 2 && box.max.x > x - SIGN_W / 2 && box.min.x < x + SIGN_W / 2;
    if (overlaps && box.max.z + .04 > z) z = box.max.z + .04;
  });
  return new THREE.Vector3(x, y, z);
}

export function createGates() {
  const group = new THREE.Group(); group.name = 'Yoga2LevelGates';
  const sign = new THREE.PlaneGeometry(2.4, 1.2), pole = new THREE.CylinderGeometry(.05, .05, 1.2, 6);
  const mark = new THREE.RingGeometry(.5, .68, 28); mark.rotateX(-Math.PI / 2);
  // The door that opens while the level loads: a lit room painted in the doorway (the person,
  // 2026-12-12: 「開門還是一片黑」) and a panelled leaf on a hinge at its left, in a frame with a step
  // and a lamp (「門太陽春」).
  const doorway = new THREE.PlaneGeometry(1.1, 1); doorway.translate(0, .5, 0);
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a1410 }), rooms = new Map();
  const room = venue => {
    if (rooms.has(venue)) return rooms.get(venue);
    const canvas = globalThis.document?.createElement('canvas'); let m = dark;
    if (canvas?.getContext) {
      canvas.width = 128; canvas.height = 256; const g = canvas.getContext('2d'), W = 128, H = 256;
      const [wall, floor, thing] = ROOM[venue] || ROOM.house;
      // One-point perspective: the back wall in the middle, floor, side walls and ceiling round it.
      const bx = 30, by = 70, bw = 68, bh = 120;
      const quad = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
      quad([[0, 0], [W, 0], [bx + bw, by], [bx, by]], shade(wall, .78));
      quad([[0, 0], [bx, by], [bx, by + bh], [0, H]], shade(wall, .7)); quad([[W, 0], [bx + bw, by], [bx + bw, by + bh], [W, H]], shade(wall, .7));
      quad([[0, H], [bx, by + bh], [bx + bw, by + bh], [W, H]], floor);
      g.fillStyle = wall; g.fillRect(bx, by, bw, bh);
      const glow = g.createRadialGradient(W / 2, by + 20, 4, W / 2, by + 30, 120); glow.addColorStop(0, 'rgba(255,240,200,.85)'); glow.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff6d8'; g.beginPath(); g.ellipse(W / 2, by - 18, 14, 5, 0, 0, 7); g.fill();
      quad([[48, 222], [80, 222], [74, 196], [54, 196]], thing);
      const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshBasicMaterial({ map: t }); shared.add(t);
    }
    rooms.set(venue, m); shared.add(m); return m;
  };
  // The leaf: two raised panels, a small window, a brass handle, built 1 m tall (scaled to the door).
  const leafParts = (() => {
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    return { slab: box(1.1, 1, .05, .55, .5, 0), panels: [box(.36, .3, .07, .32, .3, 0), box(.36, .3, .07, .78, .3, 0), box(.36, .22, .07, .32, .62, 0), box(.36, .22, .07, .78, .62, 0)], glass: box(.7, .12, .06, .55, .86, 0), knob: new THREE.SphereGeometry(.045, 10, 8).scale(1, .55, 1).translate(.95, .48, .05) };
  })();
  const hinges = new Map();
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: .9 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8a540, metalness: .7, roughness: .35 }), glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe0f0, emissive: 0x3a5a6a, roughness: .2 });
  const shared = new Set([sign, pole, mark, poleMaterial, doorway, dark, brass, glassMat, leafParts.slab, leafParts.glass, leafParts.knob, ...leafParts.panels]);
  // Frees every building's own geometry, materials and labels.
  function clear() {
    const free = new Set();
    group.traverse(o => { if (o.geometry && !shared.has(o.geometry)) free.add(o.geometry); for (const m of [o.material].flat()) if (m && !shared.has(m)) { free.add(m); if (m.map) free.add(m.map); } });
    for (const x of free) x.dispose();
    group.clear(); hinges.clear();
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
      // One-sided: a double-sided board reads backwards from behind (the person's iPhone screenshot, 2026-12-12).
      const face = new THREE.MeshBasicMaterial(texture ? { map: texture } : { color: 0xf6f1e4 });
      // Just over the door's frame and in front of whatever of the house is at that height (eaves,
      // a thatched roof): the name was hidden behind them (issue 208, the person's iPhone screenshot).
      const front = new THREE.Mesh(sign, face); front.scale.setScalar(SIGN_SCALE);
      front.position.copy(signSpot(look)); 
      // On the roof, facing south (the camera's first view) whichever way the house faces.
      // Its foot over the house's highest point (the beach hut's flag ran through the name).
      const top = new THREE.Group(); top.position.y = Math.max(look.top, new THREE.Box3().setFromObject(look.group).max.y - .5); top.rotation.y = -spot.heading;
      // The pole stops under the board and stands behind it: it ran up through the name (issue 208).
      const p = new THREE.Mesh(pole, poleMaterial); p.position.set(0, 0, -.06); const board = new THREE.Mesh(sign, face); board.position.y = 1.2;
      // The same words on the back, the right way round from the sea side.
      const back = new THREE.Mesh(sign, face); back.position.set(0, 1.2, -.01); back.rotation.y = Math.PI;
      top.add(p, board, back);
      house.add(front, top);
      const dx = look.doorX || 0, dh = look.doorH || 2.1;
      const hole = new THREE.Mesh(doorway, room(venue)); hole.position.set(dx, 0, look.doorZ + .025); hole.scale.y = dh;
      const hinge = new THREE.Group(); hinge.position.set(dx - .55, 0, look.doorZ + .05);
      const leaf = new THREE.Group(); leaf.scale.y = dh; const wood = paint(0x7a5232), panelWood = paint(0x8e6340);
      leaf.add(new THREE.Mesh(leafParts.slab, wood), ...leafParts.panels.map(p => new THREE.Mesh(p, panelWood)), new THREE.Mesh(leafParts.glass, glassMat));
      const knob = new THREE.Mesh(leafParts.knob, brass); knob.scale.y = 1 / dh; knob.position.y = .48 * (1 - 1 / dh); leaf.add(knob); hinge.add(leaf);
      // The frame round the doorway, a stone step, a lamp over it.
      const frame = paint(0xf4efe2), z0 = look.doorZ + .03;
      for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.12, dh + .12, .1), frame); post.position.set(dx + s * .61, (dh + .12) / 2, z0); house.add(post); }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.46, .16, .14), frame); lintel.position.set(dx, dh + .14, z0 + .01); house.add(lintel);
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, .1, .4), paint(0xb8b2a6)); step.position.set(dx, .05, z0 + .2); step.receiveShadow = true; house.add(step);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), paint(0xfff2c0, { emissive: state === 'closed' ? undefined : 0xffd890 })); lamp.position.set(dx + .78, dh + .05, z0 + .12); house.add(lamp);
      house.add(hole, hinge);
      if (data.level) hinges.set(data.level, hinge);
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
  // The hinge of a level's door: rotation.y from 0 (shut) to about -1.4 (open towards the street).
  return { group, show, hit, door: id => hinges.get(id) || null, dispose: () => { clear(); for (const x of shared) x.dispose(); } };
}
