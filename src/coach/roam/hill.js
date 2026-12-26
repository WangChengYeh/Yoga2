// The hill in the east with the tower on it, and the road up to it (the person, 2026-12-17: 「把鐵塔蓋在山上，可以坐車上去」).
// Only where things are, no drawing: the mountain is levelled by it (mountains.js), the road is laid along it (hill-road.js), the
// taxi drives it (play-car.js), the tower and the stop stand on it, and she stands as high as it is (play-mode.js). Metres; x east,
// z south, y up; the town's ground is 0.
import { ROAD } from './road.js?v=0.20.114';

// Laid out beside the corner of the car's road at x 21.5, z 4.6; it moves with the road (issue 1285: the town round the mat), by SHIFT.
export const SHIFT = Object.freeze({ x: ROAD.x - 21.5, z: ROAD.z - 4.6 });
const P = ([x, z]) => [x + SHIFT.x, z + SHIFT.z];
const TOP = 11, MID = { x: 40.4 + SHIFT.x, z: -10.4 + SHIFT.z }, HALF = { x: 6.2, z: 10 }; // the level ground on top
const ISLAND = { x: 40.4 + SHIFT.x, z: -6.8 + SHIFT.z, r: 3.4 };                        // where the road turns round, the stop in its middle
export const HILL = Object.freeze({ top: TOP, mid: Object.freeze(MID), half: Object.freeze(HALF), island: Object.freeze(ISLAND), wide: 3.2 /* the road */ });
/** Every place one can go, in the town's metres: the town inside its road, the road, and the hill with the tower beside it
 *  (issue 1400: 「Zoom out 要可以點到鐵塔」: the map went as far as the road, and the tower's hill lies past it). The map's
 *  farthest view fits this (stage-camera/map-view.js townFit). */
export const TOWN_EXTENT = Object.freeze({ x0: Math.min(-ROAD.west - ROAD.width / 2, MID.x - HALF.x), x1: Math.max(ROAD.x + ROAD.width / 2, MID.x + HALF.x),
  z0: Math.min(ROAD.end - ROAD.width / 2, MID.z - HALF.z), z1: Math.max(ROAD.z + ROAD.width / 2, MID.z + HALF.z) });
/** The tower's lot, as level-layout.js has the others; y: how high it lies; hill: one gets there by taxi. */
// Its door faces the north, towards the town, as the town's houses face north or south (issue 1300: 「塔也要南北向的入口」); the tower stands where it stood.
export const HILL_SPOT = Object.freeze({ x: 36.7 + SHIFT.x, z: -17.4 + SHIFT.z, cx: 40.4 + SHIFT.x, cz: -17.4 + SHIFT.z, heading: -Math.PI / 2, street: -11.8 + SHIFT.z, sea: false, hill: true, y: TOP });

// A line through the points, a step of STEP metres between two of its samples: [x, z, heading]. The first and the last point only say which way it begins and ends.
const STEP = .25;
function line(points) {
  const raw = [];
  for (let i = 1; i < points.length - 2; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, [a, b, c, d] = points.slice(i - 1, i + 3), at = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); raw.push([at(0), at(1)]);
  }
  raw.push(points.at(-2).slice()); const out = []; let left = 0;
  for (let i = 1; i < raw.length; i++) { const [a, b] = [raw[i - 1], raw[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left <= long; left += STEP) out.push([a[0] + (b[0] - a[0]) * left / long, a[1] + (b[1] - a[1]) * left / long]); left -= long; }
  return out.map(([x, z], i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; return [x, z, Math.atan2(b[0] - a[0], b[1] - a[1])]; });
}
const inner = 21.5 - ROAD.lane / 2, outer = 21.5 + ROAD.lane / 2, I = { x: 40.4, z: -6.8, r: ISLAND.r }; // as first laid out; P moves the points
// Up: from the lane by the town, just past the east stop, over the other lane and up, a hairpin, round the island to the stop. Down: from there, into the lane to the sea.
const UP = line([[inner, -27], [inner, -25.2], [inner + 1.2, -22.4], [24.2, -19.4], [27, -15.8], [28.6, -11], [28.9, -5], [29.8, .4], [33, 4.6], [37.4, 4.3], [38.9, .8], [I.x - I.r + .2, -3.2], [I.x - I.r, I.z], [I.x - 2.4, I.z - 2.4], [I.x, I.z - I.r], [I.x + 2.4, I.z - 2.4], [I.x + I.r, I.z], [I.x + I.r, I.z + 2]].map(P));
const DOWN = line([[I.x + I.r, I.z - 2], [I.x + I.r, I.z], [43, -2.6], [40.9, 1.4], [37.2, 4.5], [33, 4.5], [29.8, .4], [28.9, -5], [28.5, -12], [27, -18], [24.9, -22.8], [outer + .1, -26], [outer, -28], [outer, -30]].map(P));
// Not before it is off the car's road altogether: climbing while it still crossed the lane by the hill, its asphalt lay over that lane and the taxi drove through it, only its roof to be seen (issue 2202).
const FROM = -17.5 + SHIFT.z, UNTIL = 1.2 + SHIFT.z;                                       // it climbs from here (z, on its first leg) to here (on its last)
const LONG = (() => { const a = UP.findIndex(p => p[1] > FROM), b = UP.findIndex((p, i) => i > UP.length / 2 - 60 && p[0] > 38 + SHIFT.x && p[1] < UNTIL); return { a, b }; })();
const climb = t => { t = Math.max(0, Math.min(1, t)); return TOP * (.6 * t + .4 * t * t * (3 - 2 * t)); };
// How far it is to the road (up or down), and how high the road is there: the way down lies as high as the way up beside it.
const closest = (list, x, z) => { let best = Infinity, at = 0; for (let i = 0; i < list.length; i++) { const d = (list[i][0] - x) ** 2 + (list[i][1] - z) ** 2; if (d < best) { best = d; at = i; } } return [Math.sqrt(best), at]; };
// Between two points the height is that of the straight slope drawn there: with the nearer point's alone she went up in stairs of 7 to 15 cm.
function heightOn(list, x, z) {
  let [far, at] = closest(list, x, z), [ax, az, y] = list[at];
  for (const b of [list[at - 1], list[at + 1]]) {
    const dx = b ? b[0] - ax : 0, dz = b ? b[1] - az : 0, long = dx * dx + dz * dz; if (!(long > 0) || long > 1) continue; // the end of the way up and the start of the way down are no slope
    const t = Math.min(1, ((x - ax) * dx + (z - az) * dz) / long), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (t > 0 && d < far) { far = d; y = list[at][2] + (b[2] - list[at][2]) * t; }
  }
  return { far, y };
}
const RISING = UP.map(([x, z], i) => [x, z, climb((i - LONG.a) / (LONG.b - LONG.a))]), LAID = [...RISING, ...DOWN.map(([x, z]) => [x, z, heightOn(RISING, x, z).y])].filter((_, i) => i % 2 === 0);
const nearest = (x, z) => heightOn(LAID, x, z);
const outside = (x, z) => { const a = Math.max(0, Math.abs(x - MID.x) - HALF.x + 2.5), b = Math.max(0, Math.abs(z - MID.z) - HALF.z + 2.5); return Math.hypot(a, b) - 2.5; }; // metres outside the level ground, its corners round

/** Is (x, z) on the level ground on top? */
export const onHill = ({ x, z }) => outside(x, z) < .6;
/** How high the ground is where she or the car can be: the town 0, the top, the road between. */
export function groundAt(x, z) { if (onHill({ x, z })) return TOP; if (x < ROAD.x - ROAD.width / 2) return 0; const n = nearest(x, z); return n.far < 3 ? n.y : 0; }
/** Her soles lie on the yoga mat's top, 3.4 cm over the town's paving: off the mat she stands that much lower (she floated over the street). On the hill the
 *  paving is as high as a mat. → metres to add. */
export const MAT = Object.freeze({ x: .4, z: .87, over: .034 });
export function offMat(x, z) { if (groundAt(x, z) > 0) return 0; const out = Math.hypot(Math.max(0, Math.abs(x) - MAT.x), Math.max(0, Math.abs(z) - MAT.z)); return -MAT.over * Math.min(1, out / .25); }
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** The mountain's height there, `y` as it grew: cut and filled for the road and the top, a little under them. */
export function levelled(x, z, y) {
  if (x < 23 + SHIFT.x || x > 52 + SHIFT.x || z < -34 + SHIFT.z || z > 13 + SHIFT.z) return y;
  y += (TOP - .06 - y) * (1 - smooth(outside(x, z) / (3.4 + 1.4 * Math.max(0, TOP - y)))); // the top; the lower the slope round it, the wider its sides
  const n = nearest(x, z), road = 1 - smooth((n.far - 3.3) / 2.6); return y + (n.y - .43 - y) * road; // and the road cut into it, last
}
/** Nothing grows on the road, on the top or beside them. */
export const bare = (x, z) => outside(x, z) < 2.2 || nearest(x, z).far < 3.4;
/** Where she may walk to while she is up there. */
/** On the road up or down (issue 1366: she walks up it): within half its width of its middle. */
export const onRoadUp = (x, z) => nearest(x, z).far <= HILL.wide / 2;
export const keepOn = (x, z) => [Math.max(MID.x - HALF.x + 1, Math.min(MID.x + HALF.x - 1, x)), Math.max(MID.z - HALF.z + 1, Math.min(MID.z + HALF.z - 1, z))];

/** The two ways of the road, for the car: long: metres; at(u): { x, y, z, heading, pitch (nose up) }; samples for the asphalt. */
const way = samples => {
  const heights = samples.map(([x, z]) => (onHill({ x, z }) ? TOP : nearest(x, z).y)), long = (samples.length - 1) * STEP;
  return Object.freeze({ long, samples, heights, at(u) {
    const i = Math.max(0, Math.min(samples.length - 2, Math.floor(u / STEP))), k = Math.max(0, Math.min(1, u / STEP - i)), [a, b] = [samples[i], samples[i + 1]], mix = (p, q) => p + (q - p) * k, turn = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]));
    const c = Math.max(0, i - 4), d = Math.min(samples.length - 1, i + 5); return { x: mix(a[0], b[0]), y: mix(heights[i], heights[i + 1]), z: mix(a[1], b[1]), heading: a[2] + turn * k, pitch: Math.atan2(heights[d] - heights[c], (d - c) * STEP) };
  } });
};
export const ROAD_UP = way(UP), ROAD_DOWN = way(DOWN);
/** The stop on top (taxi-stops.js): where she waits, on the island; the sign; where she gets in; the car stands at the end of the road up. */
const J = ISLAND; // where it is now (moved with the road)
export const HILL_STOP = Object.freeze({ x: J.x + .9, z: J.z, sign: Object.freeze([J.x - .5, J.z - .9]), door: Object.freeze([J.x + J.r - 1.12, J.z]) });
