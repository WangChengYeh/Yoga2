// A pet of her own walks with her in the town (issue 1220, the person: 「寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」).
// This owns how it follows: a little behind her and to her left, walking when she walks, sitting and looking up at her when
// she stands, and there at once when she is put somewhere far (a door, a level). Which pet it is, is flow/my-pets.js's.
// Given a seat (in a level: beside her mat, issue 1274 「寵物坐哪裡很重要，不用跟著跑」) it goes there and stays sitting,
// its head turned to her wherever she goes; it does not run after her.
// createPetFollow({ make }) → { group, set(pet | null), update(time, her: { x, z, heading, y?, ground? }, hidden, seat: { x, z } | null), get spot }.
import * as THREE from 'three';
import { kitten } from '../../show-kit/kitten.js?v=0.20.116';
import { lineIsClear } from '../../show-kit/sight.js?v=0.20.116';

export const PET = Object.freeze({ side: .55, behind: .7, near: .25, walk: 1.1, run: 2.6, far: 6, size: 1.6 });
// In a level her mat is at the origin and she faces +z (the camera). Its seat there: the first clear floor (nothing standing on it
// where it sits) going round her mat: first on her right and a metre behind her: the lesson's
// camera sees it beside her, small and whole, clear of her feet in a wide stance.
// Out of her reach (Agent 2's phone shots, 2026-12-22: the black cat sat in her chest and arms in 貓牛式, the nearest seat 0.78 m
// out): on all fours, lying or in a down dog she reaches about 0.9 m each way along the mat (x), and the cat is 0.15 m to its middle;
// so a seat is at least HER_REACH.x across or HER_REACH.z behind or before her.
export const HER_REACH = Object.freeze({ x: 1.05, z: .7 });
// Not by her face either (issue 2147): in every floor lesson her head is toward +x, and a cat behind her there looked out from beside her cheek. So her
// feet's side first (-x), then far out on her head's side, and what is near her head only when nothing else is clear.
const BY_HER_FACE = 1.4, byHerFace = s => s.x > 0 && s.x < BY_HER_FACE;
const round = (...sides) => [1.25, 1.5, 1.85].flatMap(r => [-1, -.7, -.15, .5].flatMap(a => sides.map(side => Object.freeze({ x: side * r * Math.cos(a), z: r * Math.sin(a) })))), ROUND = round(-1, 1); // a: up from her side toward the camera
export const SEATS = Object.freeze([...ROUND.filter(s => !byHerFace(s)), ...ROUND.filter(byHerFace)]);
// In a show she is on her feet and the camera goes round her: her left first. On her right the pet sat right before the camera of 擂台's
// pin, over both of them (issue 2182).
export const SHOW_SEATS = Object.freeze(round(1, -1));
const FOOT = [[0, 0], [.2, 0], [-.2, 0], [0, .25], [0, -.25]], CLEAR = .08, HIGH = 2.5, top = new THREE.Vector3(), floor = new THREE.Vector3();
// Issue 1868: play-mode asks once a second in a level. Each ray went through every mesh of the level, triangle by triangle (up to 120
// rays), and on the phone (OnePlus) that took 0.5–1.3 s each second: 沙灘排球's show drew 7.4 frames a second with a pet, 15 without.
// Now only what stands round her mat is looked at, each ray only through what is above its point and only once while that thing
// stays where it is, and nothing at all when nothing there has moved (a level that moves its rooms or furniture, as 看房 does,
// still gets a new seat within the second).
const AREA = new THREE.Box3(); for (const s of SEATS) for (const [dx, dz] of FOOT) AREA.expandByPoint(floor.set(s.x + dx, CLEAR, s.z + dz)).expandByPoint(top.set(s.x + dx, HIGH, s.z + dz));
const box = new THREE.Box3(), bone = new THREE.Vector3(), REACH = .3 /* a posed limb past its bones (m) */;
/** Where o is now, as a box in the world: a posed figure by its bones, lines and points with the ray's own reach round them. */
function worldBox(o) {
  if (o.isSkinnedMesh && o.skeleton?.bones.length) { box.makeEmpty(); for (const b of o.skeleton.bones) box.expandByPoint(b.getWorldPosition(bone)); return box.expandByScalar(REACH); }
  if (o.boundingBox !== undefined) { if (!o.boundingBox) o.computeBoundingBox(); return box.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } // instanced, batched
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
  return o.isLine || o.isPoints ? box.expandByScalar(1) : box; // three.js's Raycaster meets a line or a point within 1 m of it
}
/** What could stand on a seat: each visible mesh, line or points of things round her mat, with its box. The key changes when any of them moves or changes. */
function near(things) {
  const found = [], key = [];
  for (const thing of things) thing.traverseVisible(o => {
    if (!(o.isMesh || o.isLine || o.isPoints) || !o.geometry) return;
    if (!worldBox(o).intersectsBox(AREA)) return;
    const m = [o.material].flat()[0], its = [...box.min.toArray(), ...box.max.toArray()].map(v => Math.round(v * 100)).join() + [m?.visible, m?.transparent, m?.opacity, m?.blending].join();
    found.push({ o, its, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, y1: box.max.y });
    key.push(o.id, its);
  });
  return { found, key: key.join() };
}
// What each mesh said of each point, kept until that mesh moves or changes: a level's ground can be one mesh of 400 000 points (沙灘排球's
// shore: 0.13 s a ray on the phone), and a show's ball or players moving near her mat must not send every ray through it again.
const said = new WeakMap();
function stands(f, x, z) {
  let s = said.get(f.o); if (!s || s.its !== f.its) said.set(f.o, s = { its: f.its, at: new Map() });
  const at = `${x},${z}`;
  if (!s.at.has(at)) s.at.set(at, !lineIsClear(top.set(x, HIGH, z), floor.set(x, CLEAR, z), [f.o], { deep: false })); // show-kit/sight.js says
  return s.at.get(at);
}
let was = { key: null, seat: null, seats: null };
/** The first of the seats (a lesson's; a show's: SHOW_SEATS) whose floor is clear, looking down on `things` (the level's own, without her and the pet); null if none. */
export function findSeat(things, seats = SEATS) {
  const { found, key } = near(things);
  if (key === was.key && seats === was.seats) return was.seat; // nothing round her mat has moved: the same seat
  // A posed figure (a show's players) is the box of its bones, not its triangles: a ray through a skinned mesh first moves every
  // vertex by its bones, and the figures move all the time.
  const clear = (x, z) => {
    const over = found.filter(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
    return !over.some(f => (f.o.isSkinnedMesh ? f.y1 > CLEAR : stands(f, x, z))); // nothing stands there
  };
  const seat = seats.find(s => FOOT.every(([dx, dz]) => clear(s.x + dx, s.z + dz))) || null;
  was = { key, seat, seats };
  return seat;
}

/** pet: { kind: 'cat' | 'dog', look: one of the kit's names or { fur, dark, light, eye } }. */
const made = (pet, doing) => kitten({ kind: pet.kind === 'dog' ? 'dog' : 'cat', look: pet.look || 'orange', doing, size: pet.size || PET.size, seed: 7 });

export function createPetFollow({ make = made } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2Pet';
  let eye = null; // somebody looks at it from there (cats.notice)
  let pet = null, walker = null, sitter = null, x = 0, z = 0, heading = 0, before = null, pace = 0, placed = false, seatWas = null;
  const drop = () => { for (const k of [walker, sitter]) if (k) { group.remove(k.group); k.group.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); } walker = sitter = null; };
  const shown = () => (walker?.group.visible ? walker : sitter);
  /** It alone, as show-kit/kitten.js kittens() gives several: what a tap on it needs (kitten-look.js, issue 2529). Looked at, it stays where it is and looks back. */
  const cats = {
    group,
    spots() { if (!pet || !group.visible) return []; group.updateWorldMatrix(true, true); const k = shown(); return [{ x, y: k.group.position.y, z, turn: heading, head: k.head.getWorldPosition(new THREE.Vector3()).toArray(), size: k.group.scale.x, doing: k.doing, kind: pet.kind === 'dog' ? 'dog' : 'cat', hers: true }]; },
    box() { group.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(shown().group, true); },
    notice(index, from) { eye = from ? { x: from.x, y: from.y ?? 0, z: from.z } : null; },
  };
  return {
    group, cats,
    get pet() { return pet; },
    /** Where it is now: { x, z, heading, walking } (null with none). */
    get spot() { return pet ? { x, z, heading, walking: pace > .5 } : null; },
    set(next) {
      if (JSON.stringify(next || null) === JSON.stringify(pet)) return;
      drop(); eye = null; pet = next || null; placed = false; if (!pet) return;
      walker = make(pet, 'walk'); sitter = make(pet, 'sit'); group.add(walker.group, sitter.group);
    },
    update(time, her, hidden = false, seat = null) {
      const dt = before == null ? 0 : Math.min(.1, Math.max(0, time - before)); before = time;
      group.visible = Boolean(pet) && !hidden; if (!pet || !her) return;
      // Its place: behind her and to her left, as she faces.
      // Its place: its seat if it has one, else behind her and to her left, as she faces.
      const sin = Math.sin(her.heading || 0), cos = Math.cos(her.heading || 0), tx = seat ? seat.x : her.x - sin * PET.behind + cos * PET.side, tz = seat ? seat.z : her.z - cos * PET.behind - sin * PET.side;
      const stays = eye && placed, dx = stays ? 0 : tx - x, dz = stays ? 0 : tz - z, gap = Math.hypot(dx, dz), seatNow = seat ? `${seat.x},${seat.z}` : null;
      if (seatNow !== seatWas) { if (!seat || !seatWas) placed = false; seatWas = seatNow; } // into a level, back to the town: there at once; another seat in the level (a show's people came over its own): it trots there, as anything that steps aside
      if (!placed || gap > PET.far) { x = tx; z = tz; heading = seat ? Math.atan2(her.x - x, her.z - z) : her.heading || 0; pace = 0; placed = true; }
      else if (gap > (seat ? .005 : PET.near)) { const speed = gap > 1.5 ? PET.run : PET.walk, step = Math.min(gap, speed * dt); x += dx / gap * step; z += dz / gap * step; heading = turnTo(heading, Math.atan2(dx, dz), dt * 8); pace += (1 - pace) * Math.min(1, dt * 8); }
      else { heading = turnTo(heading, stays ? Math.atan2(eye.x - x, eye.z - z) : Math.atan2(her.x - x, her.z - z), dt * 4); pace += (0 - pace) * Math.min(1, dt * 6); } // still: it looks at her
      // The ground under itself, not under her: 0.9 m behind her on the road up the hill that is 0.4 m higher or lower, and going down she had it all under the road (the person, 2026-12-26).
      const walking = pace > .5, high = her.ground && !seat ? her.ground(x, z) : her.y || 0;
      for (const [k, on] of [[walker, walking], [sitter, !walking]]) { k.group.visible = on; k.group.position.set(x, high, z); k.group.rotation.y = heading; }
      (walking ? walker : sitter).update(time, { walking: walking ? Math.min(1.6, pace * (gap > 1.5 ? 1.6 : 1)) : 0, ...(stays ? { noticed: true, toward: [0, Math.max(0, Math.min(.75, .8 * Math.atan2(eye.y - high - .5, Math.hypot(eye.x - x, eye.z - z))))] } : {}) });
    },
    dispose() { drop(); pet = null; },
  };
}
const turnTo = (from, to, k) => { const off = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + off * Math.min(1, k); };
