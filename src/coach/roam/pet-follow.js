// A pet of her own walks with her in the town (issue 1220, the person: 「寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」).
// This owns how it follows: a little behind her and to her left, walking when she walks, sitting and looking up at her when
// she stands, and there at once when she is put somewhere far (a door, a level). Which pet it is, is flow/my-pets.js's.
// createPetFollow({ make }) → { group, set(pet | null), update(time, her: { x, z, heading, y? }, hidden), get spot }.
import * as THREE from 'three';
import { kitten } from '../../show-kit/kitten.js?v=0.19.12';

export const PET = Object.freeze({ side: .55, behind: .7, near: .25, walk: 1.1, run: 2.6, far: 6, size: 1.6 });

/** pet: { kind: 'cat' | 'dog', look: one of the kit's names or { fur, dark, light, eye } }. */
const made = (pet, doing) => kitten({ kind: pet.kind === 'dog' ? 'dog' : 'cat', look: pet.look || 'orange', doing, size: pet.size || PET.size, seed: 7 });

export function createPetFollow({ make = made } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2Pet';
  let pet = null, walker = null, sitter = null, x = 0, z = 0, heading = 0, before = null, pace = 0, placed = false;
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
    update(time, her, hidden = false) {
      const dt = before == null ? 0 : Math.min(.1, Math.max(0, time - before)); before = time;
      group.visible = Boolean(pet) && !hidden; if (!pet || !her) return;
      // Its place: behind her and to her left, as she faces.
      const sin = Math.sin(her.heading || 0), cos = Math.cos(her.heading || 0), tx = her.x - sin * PET.behind + cos * PET.side, tz = her.z - cos * PET.behind - sin * PET.side;
      const dx = tx - x, dz = tz - z, gap = Math.hypot(dx, dz);
      if (!placed || gap > PET.far) { x = tx; z = tz; heading = her.heading || 0; pace = 0; placed = true; }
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
