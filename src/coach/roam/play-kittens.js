// The town's kittens and the yoga hall's (the person, 2026-12-16: 「放幾隻小貓在房內、街道」). The kitten itself is
// show-kit/kitten.js; here is only where they are. In the town they are bigger than real: the map is seen from far above.
// On the streets' north side: a building on the south side hides its own sidewalk from the map's camera.
// Never at a door's spot (TOWN.stand) nor on the car's road (ROAD).
import { kittens } from '../../show-kit/kitten.js?v=0.20.120';
import { TOWN } from './level-layout.js?v=0.20.120';

const [NEAR_ST] = TOWN.streets, MAIN = TOWN.avenues[0], WALKWAY = NEAR_ST - TOWN.stand; // the near street's sidewalk on the town's side; the main street (issue 1285)
export const TOWN_KITTENS = Object.freeze([
  { look: 'orange', size: 2, speed: .7, path: [[-7.8, NEAR_ST - 1.2], [-4.6, NEAR_ST - .8], [-1.4, NEAR_ST - 1.4]] },
  { look: 'grey', size: 2, doing: 'sit', at: [-10.6, 0, WALKWAY], turn: 25 },
  { look: 'cream', size: 2, doing: 'sleep', at: [-3, 0, WALKWAY], turn: -20 },
  { look: 'black', size: 2, speed: .6, path: [[MAIN + 1, 7.6], [MAIN + 1.2, 9.3], [MAIN + 1, 11]] /* beside the hall's door, never across where she comes out and stands */ },
  { look: 'cream', size: 2, doing: 'sit', at: [10.6, 0, WALKWAY], turn: -20 },
]);
/** Where she stands to look at a kitten: BESIDE metres from it (issue 789: 「要走過去」; a metre was too near for one a metre long, issue 802:
 *  「Luna跟貓咪的距離要可以看到貓全身」), on its street's side, or
 *  for one in the middle of the street on the side she comes from. → a spot for level-layout.js routeTo(). */
export const NEAR = 2.1, BESIDE = 2, TOO_NEAR = .7; // nearer than that she looks down through her own body
export function besideKitten(cat, from) {
  const street = [...TOWN.streets].sort((a, b) => Math.abs(a - cat.z) - Math.abs(b - cat.z))[0], off = street - cat.z;
  if (Math.abs(off) >= 1) return { x: cat.x, z: cat.z + Math.sign(off) * BESIDE, street };
  const comes = Math.abs(from.z - street) < TOWN.street / 2 + TOWN.side ? from.x : 0;
  return { x: cat.x + (comes < cat.x ? -1 : 1) * BESIDE, z: cat.z, street };
}
export const createTownKittens = ({ lowPower = false } = {}) => kittens(lowPower ? TOWN_KITTENS.slice(0, 2) : TOWN_KITTENS);

// In the yoga hall: behind the mat and beside it, so no arm or leg of a lesson reaches them and they hide nothing of her.
export const HALL_KITTENS = Object.freeze([
  { look: 'orange', doing: 'sit', at: [-.56, 0, -1.35], turn: 22 },
  { look: 'grey', doing: 'sleep', at: [.6, 0, -1.3], turn: -25, down: [-1.15, 0, -1.6] }, // down: where it sleeps in a floor lesson: her head comes down right before the first place (issue 2147)
]);
export const createHallKittens = () => kittens(HALL_KITTENS);
