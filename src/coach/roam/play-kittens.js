// The town's kittens and the yoga hall's (the person, 2026-12-16: 「放幾隻小貓在房內、街道」). The kitten itself is
// show-kit/kitten.js; here is only where they are. In the town they are bigger than real: the map is seen from far above.
// On the streets' north side: a building on the south side hides its own sidewalk from the map's camera.
// Never at a door's spot (TOWN.stand) nor on the car's road (ROAD).
import { kittens } from '../../show-kit/kitten.js?v=0.17.114';

export const TOWN_KITTENS = Object.freeze([
  { look: 'orange', size: 2, speed: .7, path: [[-7.6, -7.9], [-4.4, -7.6], [-1.4, -8.1]] },
  { look: 'grey', size: 2, doing: 'sit', at: [-6.5, 0, -9.1], turn: 25 },
  { look: 'cream', size: 2, doing: 'sleep', at: [-2.5, 0, -9.1], turn: -20 },
  { look: 'black', size: 2, speed: .6, path: [[-7, -19.5], [-1, -20.3], [6.5, -19.6]] },
  { look: 'cream', size: 2, doing: 'sit', at: [6.7, 0, -9.1], turn: -20 },
]);
export const createTownKittens = ({ lowPower = false } = {}) => kittens(lowPower ? TOWN_KITTENS.slice(0, 2) : TOWN_KITTENS);

// In the yoga hall: behind the mat and beside it, so no arm or leg of a lesson reaches them and they hide nothing of her.
export const HALL_KITTENS = Object.freeze([
  { look: 'orange', doing: 'sit', at: [-.56, 0, -1.35], turn: 22 },
  { look: 'grey', doing: 'sleep', at: [.6, 0, -1.3], turn: -25 },
]);
export const createHallKittens = () => kittens(HALL_KITTENS);
