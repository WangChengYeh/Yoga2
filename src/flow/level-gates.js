// The buildings of one chapter on the 娛樂模式 map (a small town, level-layout.js): a building per
// level shaped after its venue (level-buildings.js), its number and name over the door and on a
// board on the roof (read from the start view too), the state (done / open / closed) on the signs
// and the ring on the street where she must stand to go in, and a building for the next chapter.
import * as THREE from 'three';
import { shadeUnder, wallPicture } from '../coach/roam/town-look.js?v=0.20.103';
import { TOWN } from '../coach/roam/level-layout.js?v=0.20.103';
import { buildingFor } from './level-buildings.js?v=0.20.103';
import { tapped } from '../coach/roam/tap-box.js?v=0.20.103';

// The state shows on the signs and the ring; a closed level's building is grey.
// The roof board's face, world yaw: +x, south (the hill); its back reads from the north (issue 1295).
export const ROOF_FACING = Math.PI / 2;
// Read from far too (issue 1313: 「都看不到房子上的名字」): from over the town a board standing up is seen edge-on and small. Each
// frame it is drawn the board leans towards the camera (as far as straight up), and far off it is as large as READ of the
// picture's height, up to MOST times its own: rows of houses stand 6.2 m apart, a board 2.4 m wide, so no name runs into the next.
export const BOARD = Object.freeze({ READ: .045, MOST: 2.5, LEAN: 1.45 });
const seenFrom = new THREE.Vector3();
/** The roof board (face: its group, both sides, at its middle over the pole) towards the camera, and large enough to read. */
export function boardToward(top, face, camera) {
  seenFrom.setFromMatrixPosition(camera.matrixWorld); top.worldToLocal(seenFrom); seenFrom.y -= face.position.y;
  const along = Math.abs(seenFrom.z), side = seenFrom.z >= 0 ? 1 : -1, far = seenFrom.length();
  face.rotation.x = -side * Math.min(BOARD.LEAN, Math.max(0, Math.atan2(seenFrom.y, along)));
  const k = Math.min(BOARD.MOST, Math.max(1, BOARD.READ * far * 2 * Math.tan((camera.fov || 50) * Math.PI / 360) / 1.2));
  face.scale.setScalar(k); face.position.y = .6 + .6 * k; face.updateMatrixWorld(true);
}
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
// The doors (issue 703, the person, 2026-12-16: 「門跟人的位置不對，人不動門無法越過人，門改左右內開」): two leaves
// that open inward, into a short porch built out from the doorway, so nothing swings towards the street; she stands
// on the door's middle line, clear of the porch. The leaves turn about their hinges at the porch's front.
export const LEAF = .55, PORCH = .62, OPEN = 1.4, CLEAR = .45;
/** Where she stands to go in, in the house's own frame: on the door's middle line, CLEAR in front of the porch, or
 *  where the street spot is if that is farther out. herZ: the spot's distance from the house's middle. */
export function standLocal(look, herZ) { return { x: look.doorX || 0, z: Math.max(herZ, look.doorZ + PORCH + CLEAR) }; }
/** The same in the world: the street spot moved to the door (x, z), the rest of the spot kept. */
export function standSpot(spot, look) {
  const herZ = Math.hypot(spot.x - spot.cx, spot.z - spot.cz), at = standLocal(look, herZ), c = Math.cos(spot.heading), s = Math.sin(spot.heading);
  return Object.freeze({ ...spot, x: spot.cx + at.x * c + at.z * s, z: spot.cz - at.x * s + at.z * c });
}

export function signSpot(look) {
  const x = look.doorX || 0, y = (look.doorH || 2.1) + .24 + SIGN_H / 2;
  let z = look.doorZ + PORCH + .04;   // over the porch's front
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

export function createGates({ slope = null } = {}) { // slope: what stands on the hill goes with its side (issue 1159)
  const group = new THREE.Group(); group.name = 'Yoga2LevelGates';
  const sign = new THREE.PlaneGeometry(2.4, 1.2), pole = new THREE.CylinderGeometry(.05, .05, 1.2, 6);
  const mark = new THREE.RingGeometry(.5, .68, 28); mark.rotateX(-Math.PI / 2);
  // The door that opens while the level loads: a lit room painted in the doorway (the person,
  // 2026-12-12: 「開門還是一片黑」) and two panelled leaves that open inward in a short porch with a step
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
  // A leaf (one of two): two raised panels, a small window, a brass handle at its free edge, built 1 m tall (scaled to the door).
  const leafParts = (() => {
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    return { slab: box(LEAF, 1, .05, LEAF / 2, .5, 0), panels: [box(.38, .3, .07, LEAF / 2, .3, 0), box(.38, .22, .07, LEAF / 2, .62, 0)], glass: box(.34, .12, .06, LEAF / 2, .86, 0), knob: new THREE.SphereGeometry(.045, 10, 8).scale(1, .55, 1).translate(LEAF - .08, .48, .05) };
  })();
  const doors = new Map(), stands = new Map();
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: .9 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8a540, metalness: .7, roughness: .35 }), glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe0f0, emissive: 0x3a5a6a, roughness: .2 });
  const shared = new Set([sign, pole, mark, poleMaterial, doorway, dark, brass, glassMat, leafParts.slab, leafParts.glass, leafParts.knob, ...leafParts.panels]);
  const wall = wallPicture(), under = shadeUnder(); if (wall) shared.add(wall); for (const x of under.shared) shared.add(x);
  // Frees every building's own geometry, materials and labels.
  function clear() {
    const free = new Set();
    group.traverse(o => { if (o.geometry && !shared.has(o.geometry)) free.add(o.geometry); for (const m of [o.material].flat()) if (m && !shared.has(m)) { free.add(m); if (m.map) free.add(m.map); } });
    for (const x of free) x.dispose();
    for (const placed of group.children) for (const o of placed.children) slope?.drop(o);
    group.clear(); doors.clear(); stands.clear();
  }
  // map: level-layout.js chapterMap(); each building's meshes carry userData.level (or .chapter).
  function show(map) {
    clear();
    const add = (spot, lines, state, venue, data) => {
      const c = COLOR[state], house = new THREE.Group();
      house.position.set(spot.cx, spot.y || 0, spot.cz); house.rotation.y = spot.heading;
      // Closed: the venue's shape in greys.
      const paint = (color, { opacity, emissive, side } = {}) => {
        if (state === 'closed') { const v = new THREE.Color(color), k = (v.r + v.g + v.b) / 3 * .8 + .1; color = new THREE.Color(k, k, k); emissive = undefined; }
        return new THREE.MeshStandardMaterial({ color, roughness: .8, ...(wall && emissive == null && opacity == null ? { map: wall } : {}), ...(opacity != null ? { transparent: true, opacity } : {}), ...(emissive != null ? { emissive, emissiveIntensity: .8 } : {}), ...(side != null ? { side } : {}) });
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
      // On the roof, facing south and north (+x, the hill, and -x) whichever way the house faces: the map
      // looks along the main street, and boards facing the sea and west were edge-on (issue 1295).
      // Its foot over the house's highest point (the beach hut's flag ran through the name).
      const top = new THREE.Group(); top.position.y = Math.max(look.top, new THREE.Box3().setFromObject(look.group).max.y - .5); top.rotation.y = ROOF_FACING - spot.heading;
      // The pole stops under the board and stands behind it: it ran up through the name (issue 208).
      const p = new THREE.Mesh(pole, poleMaterial); p.position.set(0, 0, -.06); const board = new THREE.Mesh(sign, face);
      // The same words on the back, the right way round from the north.
      const back = new THREE.Mesh(sign, face); back.position.set(0, 0, -.01); back.rotation.y = Math.PI;
      const words = new THREE.Group(); words.name = 'Yoga2RoofBoard'; words.userData.sign = lines.join(' '); words.position.y = 1.2; words.add(board, back); top.add(p, words);
      board.onBeforeRender = back.onBeforeRender = (renderer, scene, camera) => boardToward(top, words, camera); // three.js: before its place on the screen is worked out
      house.add(front, top);
      const dx = look.doorX || 0, dh = look.doorH || 2.1;
      const hole = new THREE.Mesh(doorway, room(venue)); hole.name = 'Yoga2Doorway'; hole.position.set(dx, 0, look.doorZ + .1 /* before all that stands out of a front: 第 5, 11, 12 and 13 關 have up to 9 cm, and a piece of it hung in the open door */); hole.scale.y = dh;
      // Two leaves at the porch's front, hinged at its sides; each turns inward (its free edge away from the street).
      const porchFront = look.doorZ + PORCH, wood = paint(0x7a5232), panelWood = paint(0x8e6340), leaves = [];
      for (const side of [-1, 1]) {
        const hinge = new THREE.Group(); hinge.position.set(dx + side * LEAF, 0, porchFront);
        const leaf = new THREE.Group(); leaf.scale.set(-side, dh, 1);   // the right leaf is the left one mirrored
        leaf.add(new THREE.Mesh(leafParts.slab, wood), ...leafParts.panels.map(p => new THREE.Mesh(p, panelWood)), new THREE.Mesh(leafParts.glass, glassMat));
        const knob = new THREE.Mesh(leafParts.knob, brass); knob.scale.y = 1 / dh; knob.position.y = .48 * (1 - 1 / dh); leaf.add(knob);
        hinge.add(leaf); hinge.name = 'Yoga2DoorLeaf'; house.add(hinge); leaves.push([hinge, -side]);
      }
      // The porch: side walls and a roof from the doorway out to the leaves, a stone step before them, a lamp over it.
      const frame = paint(0xf4efe2), z0 = look.doorZ;
      for (const s of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(.12, dh + .12, PORCH + .06), frame); wall.position.set(dx + s * (LEAF + .06), (dh + .12) / 2, z0 + PORCH / 2); house.add(wall); }
      const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(1.46, .16, PORCH + .14), frame); roofSlab.position.set(dx, dh + .14, z0 + PORCH / 2 + .04); house.add(roofSlab);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * LEAF, .04, PORCH), paint(0xb8b2a6)); floor.position.set(dx, .02, z0 + PORCH / 2); floor.receiveShadow = true; house.add(floor);
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, .1, .3), paint(0xb8b2a6)); step.position.set(dx, .05, porchFront + .15); step.receiveShadow = true; house.add(step);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), paint(0xfff2c0, { emissive: state === 'closed' ? undefined : 0xffd890 })); lamp.position.set(dx + .78, dh + .05, porchFront + .12); house.add(lamp);
      house.add(hole);
      // p from 0 (shut) to 1 (open): both leaves together (level-door.js drives p).
      const door = { set(p) { for (const [hinge, turn] of leaves) hinge.rotation.y = turn * OPEN * p; }, leaves: leaves.map(([h]) => h) };
      if (data.level) doors.set(data.level, door);
      stands.set(data.level ?? `chapter:${data.chapter}`, standSpot(spot, look));
      // Where she stands to go in: a ring on the street before the door.
      const at = stands.get(data.level ?? `chapter:${data.chapter}`);
      const ring = new THREE.Mesh(mark, new THREE.MeshBasicMaterial({ color: c.sign, transparent: true, opacity: .85, depthWrite: false })); ring.position.set(at.x, (spot.y || 0) + (spot.y ? .09 : .012), at.z);
      const placed = new THREE.Group(); placed.add(house, ring); const dark = spot.hill ? null /* a shade is painted on the town's ground */ : under.house(...(Math.abs(Math.sin(spot.heading)) > .5 ? [TOWN.building.d, TOWN.building.w] : [TOWN.building.w, TOWN.building.d]), { x: spot.cx, z: spot.cz }); if (dark) placed.add(dark);
      // No shadow from a house: the light's shadow reaches 2.5 m round her (devices/display/lighting.js), so a house's was cut off
      // and changed shape as she walked by (issue 874). She, the taxi and the kittens have theirs.
      placed.traverse(o => { o.userData = { ...data, ...(o.userData.sign ? { sign: o.userData.sign } : {}) /* the board's words, for an AI that is let in (screen-words.js) */ }; o.castShadow = false; });
      placed.name = data.level ? `Yoga2Gate-${data.level}` : `Yoga2Door-${data.chapter}`;
      if (spot.hill) { slope?.put(house, spot.cx, spot.cz); slope?.put(ring, spot.cx, spot.cz); }
      group.add(placed);
    };
    for (const gate of map.gates) add(gate.spot, [`第 ${gate.number} 關`, gate.name], gate.done ? 'done' : gate.open ? 'open' : 'closed', gate.venue, { level: gate.id, open: gate.open });
    if (map.door) add(map.door.spot, ['下一章', ''], map.door.open ? 'open' : 'closed', 'house', { chapter: map.door.chapter, open: map.door.open });
  }
  const pick = new THREE.Raycaster(), at = new THREE.Vector2();
  // A tap on the canvas (x, y in -1…1): the building under it, or null. Not on it, but within a finger of its outline on the
  // screen (tap-box.js, the taxi's rule; the person, 2026-12-19, of the whole town on the phone: 「Easy for me to click」): the
  // nearest such building. high: the screen's height in pixels.
  const boxes = new WeakMap(), middle = new THREE.Vector3();
  function hit(x, y, camera, high = globalThis.innerHeight || 800) {
    at.set(x, y); pick.setFromCamera(at, camera);
    const on = pick.intersectObjects(group.children, true)[0]?.object.userData; if (on) return on;
    let best = null, far = Infinity;
    for (const placed of group.children) {
      if (!boxes.has(placed)) boxes.set(placed, placed.children.filter(o => o.name !== 'Yoga2Shade' /* painted on the street round it: a tap there is on the paving */).reduce((all, o) => all.expandByObject(o), new THREE.Box3())); const b = boxes.get(placed);
      const corner = (i, v) => v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
      if (b.isEmpty() || !tapped({ camera, x, y, high, corner, middle: b.getCenter(middle) })) continue;
      const p = b.getCenter(middle).project(camera), d = Math.hypot(p.x - x, (p.y - y) / camera.aspect); if (d < far) { far = d; best = placed; }
    }
    return best?.userData ?? null;
  }
  // A level's door: { set(p) } turns both leaves inward, p 0 (shut) to 1 (open). stand(place): where she stands to go
  // in (a gate, or the map's next-chapter door), or null before show().
  const stand = place => (place ? stands.get(place.id ?? `chapter:${place.chapter}`) ?? null : null);
  return { group, show, hit, stand, door: id => doors.get(id) || null, dispose: () => { clear(); for (const x of shared) x.dispose(); } };
}
