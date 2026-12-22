// A pet of her own walks with her in the town (issue 1220, the person: 「寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」).
// This owns how it follows: a little behind her and to her left, walking when she walks, sitting and looking up at her when
// she stands, and there at once when she is put somewhere far (a door, a level). Which pet it is, is flow/my-pets.js's.
// Given a seat (in a level: beside her mat, issue 1274 「寵物坐哪裡很重要，不用跟著跑」) it goes there and stays sitting,
// its head turned to her wherever she goes; it does not run after her.
// createPetFollow({ make }) → { group, set(pet | null), update(time, her: { x, z, heading, y? }, hidden, seat: { x, z } | null), get spot }.
import * as THREE from 'three';
import { kitten } from '../../show-kit/kitten.js?v=0.19.156';
import { lineIsClear } from '../../show-kit/sight.js?v=0.19.156';

export const PET = Object.freeze({ side: .55, behind: .7, near: .25, walk: 1.1, run: 2.6, far: 6, size: 1.6 });
// In a level her mat is at the origin and she faces +z (the camera). Its seat there: the first clear floor (nothing standing on it
// where it sits) going round her mat: first on her left and half a metre behind her: the lesson's
// camera sees it beside her, small and whole, clear of her feet in a wide stance.
// Out of her reach (Agent 2's phone shots, 2026-12-22: the black cat sat in her chest and arms in 貓牛式, the nearest seat 0.78 m
// out): on all fours, lying or in a down dog she reaches about 0.9 m each way along the mat (x), and the cat is 0.15 m to its middle;
// so a seat is at least HER_REACH.x across or HER_REACH.z behind or before her.
export const HER_REACH = Object.freeze({ x: 1.05, z: .7 });
export const SEATS = Object.freeze([1.25, 1.5, 1.85].flatMap(r => [-1, -.7, -.15, .5].flatMap(a => [1, -1].map(side => Object.freeze({ x: side * r * Math.cos(a), z: r * Math.sin(a) }))))); // a: up from her side toward the camera
const FOOT = [[0, 0], [.2, 0], [-.2, 0], [0, .25], [0, -.25]], CLEAR = .08, top = new THREE.Vector3(), floor = new THREE.Vector3();
/** The first of SEATS whose floor is clear, looking down on `things` (the level's own, without her and the pet); null if none. */
export function findSeat(things) {
  const clear = (x, z) => lineIsClear(top.set(x, 2.5, z), floor.set(x, CLEAR, z), things); // nothing stands there (show-kit/sight.js says)
  return SEATS.find(s => FOOT.every(([dx, dz]) => clear(s.x + dx, s.z + dz))) || null;
}

/** pet: { kind: 'cat' | 'dog', look: one of the kit's names or { fur, dark, light, eye } }. */
const made = (pet, doing) => kitten({ kind: pet.kind === 'dog' ? 'dog' : 'cat', look: pet.look || 'orange', doing, size: pet.size || PET.size, seed: 7 });

export function createPetFollow({ make = made } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2Pet';
  let pet = null, walker = null, sitter = null, x = 0, z = 0, heading = 0, before = null, pace = 0, placed = false, seatWas = null;
  const drop = () => { for (const k of [walker, sitter]) if (k) { group.remove(k.group); k.group.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); } walker = sitter = null; };
  return {
    group,
    get pet() { return pet; },
    /** Where it is now: { x, z, heading, walking } (null with none). */
    get spot() { return pet ? { x, z, heading, walking: pace > .5 } : null; },
    set(next) {
      if (JSON.stringify(next || null) === JSON.stringify(pet)) return;
      drop(); pet = next || null; placed = false; if (!pet) return;
      walker = make(pet, 'walk'); sitter = make(pet, 'sit'); group.add(walker.group, sitter.group);
    },
    update(time, her, hidden = false, seat = null) {
      const dt = before == null ? 0 : Math.min(.1, Math.max(0, time - before)); before = time;
      group.visible = Boolean(pet) && !hidden; if (!pet || !her) return;
      // Its place: behind her and to her left, as she faces.
      // Its place: its seat if it has one, else behind her and to her left, as she faces.
      const sin = Math.sin(her.heading || 0), cos = Math.cos(her.heading || 0), tx = seat ? seat.x : her.x - sin * PET.behind + cos * PET.side, tz = seat ? seat.z : her.z - cos * PET.behind - sin * PET.side;
      const dx = tx - x, dz = tz - z, gap = Math.hypot(dx, dz), seatNow = seat ? `${seat.x},${seat.z}` : null;
      if (seatNow !== seatWas) { placed = false; seatWas = seatNow; } // a new seat (into a level, back to the town): there at once
      if (!placed || gap > PET.far) { x = tx; z = tz; heading = seat ? Math.atan2(her.x - x, her.z - z) : her.heading || 0; pace = 0; placed = true; }
      else if (gap > PET.near) { const speed = gap > 1.5 ? PET.run : PET.walk, step = Math.min(gap, speed * dt); x += dx / gap * step; z += dz / gap * step; heading = turnTo(heading, Math.atan2(dx, dz), dt * 8); pace += (1 - pace) * Math.min(1, dt * 8); }
      else { heading = turnTo(heading, Math.atan2(her.x - x, her.z - z), dt * 4); pace += (0 - pace) * Math.min(1, dt * 6); } // still: it looks at her
      const walking = pace > .5;
      for (const [k, on] of [[walker, walking], [sitter, !walking]]) { k.group.visible = on; k.group.position.set(x, her.y || 0, z); k.group.rotation.y = heading; }
      (walking ? walker : sitter).update(time, { walking: walking ? Math.min(1.6, pace * (gap > 1.5 ? 1.6 : 1)) : 0 });
    },
    dispose() { drop(); pet = null; },
  };
}
const turnTo = (from, to, k) => { const off = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + off * Math.min(1, k); };
