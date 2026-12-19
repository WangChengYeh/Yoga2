// The car's road (the person, 2026-12-15: 「最下面真的開一條柏油道路，給車子開」; issue 846: 「這條馬路有ㄇ型在city 外圍，
// 車子就是沿著ㄇ開」): asphalt, two lanes, round the city on three sides, open to the sea in the north. Only the way it
// runs, no drawing: the car (play-car.js), the asphalt (play-world.js), the mountains beyond it (mountains.js) and how
// far she may walk (play-motion.js) all ask here. Metres; x east, z south.
// x: the east side; west: the west side, round the block west of the town too (issue 1070); z: the side below the map; end: where it stops at the sand.
export const ROAD = Object.freeze({ x: 40, west: 40, z: 22, end: -17.5, /* round the town with the mat in its middle, on to the sand (issue 1285) */ corner: 6, width: 6, lane: 3 });
const { x: X, west: W, z: Z, end: END, corner: C } = ROAD, LEG = Z - C - END, BASE = X + W - 2 * C;
/** How long the line `out` metres outside the road's middle is. */
export const roadLength = (out = 0) => 2 * LEG + BASE + Math.PI * (C + out);
/** d metres along that line from the west end: down the west side, east along the bottom, up the east side. Before 0 and
 *  past its length it runs straight on. heading: 0 = south, π/2 = east (as the car's). */
export function roadAt(d, out = 0) {
  const bend = (C + out) * Math.PI / 2;
  if (d < LEG) return { x: -W - out, z: END + d, heading: 0 };
  d -= LEG;
  const round = (middle, heading) => ({ x: middle - (C + out) * Math.cos(heading), z: Z - C + (C + out) * Math.sin(heading), heading });
  if (d < bend) return round(-W + C, d / (C + out));
  d -= bend;
  if (d < BASE) return { x: -W + C + d, z: Z + out, heading: Math.PI / 2 };
  d -= BASE;
  if (d < bend) return round(X - C, Math.PI / 2 + d / (C + out));
  return { x: X + out, z: Z - C - (d - bend), heading: Math.PI };
}
/** How far (x, z) is from the road's middle line. */
export function offRoad(x, z) {
  const a = Math.abs(x), S = x < 0 ? W : X; // the side of the road on x's side
  if (a > S - C && z > Z - C) return Math.abs(Math.hypot(a - S + C, z - Z + C) - C);
  return Math.min(Math.hypot(a - S, Math.max(0, END - z, z - Z + C)), Math.hypot(Math.max(0, a - S + C), z - Z));
}
/** She walks as far as the road's outer edge, not into the mountain. */
export const WALK = Object.freeze({ x: X + ROAD.width / 2 - .3, west: W + ROAD.width / 2 - .3, south: Z + ROAD.width / 2 - .3, north: -19.5 });
