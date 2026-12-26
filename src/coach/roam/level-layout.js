// Pure functions over the level data: numbers, chapters, gate places, what is open.
// They take the data as arguments, so the tests can run them on 100 made-up levels.

import { HILL_SPOT, ROAD_UP, onHill, onRoadUp } from './hill.js?v=0.20.110';

// Levels in play order, each with its number (1…), chapter and place in the chapter.
export function levelOrder(levels, chapters) {
  const byId = new Map(levels.map(level => [level.id, level]));
  if (byId.size !== levels.length) throw new Error('Two levels share an id');
  const seen = new Set(), order = [];
  chapters.forEach((chapter, chapterIndex) => chapter.levels.forEach((id, indexInChapter) => {
    const level = byId.get(id);
    if (!level) throw new Error(`Chapter ${chapter.id} lists an unknown level: ${id}`);
    if (seen.has(id)) throw new Error(`Level ${id} is in more than one place`);
    seen.add(id);
    order.push(Object.freeze({ ...level, number: order.length + 1, chapter: chapter.id, chapterName: chapter.name, chapterIndex, indexInChapter, block: chapter.block || 0 }));
  }));
  const loose = levels.filter(level => !seen.has(level.id)).map(level => level.id);
  if (loose.length) throw new Error(`Levels in no chapter: ${loose.join(', ')}`);
  return Object.freeze(order);
}

// Open: the first level, and each one after a level that is done (or every level when all is set).
// The yoga hall (kind 'hall') is always open and never blocks the level after it.
// A level with a show and a lesson; a building of another kind (the hall, the Cosplay 館) is never the next level to do,
// to download ahead or to finish, and it is always open.
/** The kinds of level that are a room to choose things in, no show and no lesson (flow/rooms.js). */
export const ROOMS = Object.freeze(['wardrobe', 'company', 'pets']);
export const isLesson = level => Boolean(level) && !level.kind;
export const isOpen = (order, done, index, { all = false } = {}) => all || index === 0 || !isLesson(order[index]) || !isLesson(order[index - 1]) || Boolean(done?.[order[index - 1]?.id]);

// The chapter to show: the one with the first level not done yet (the last chapter when all are done).
export function currentChapter(order, done) {
  const next = order.find(level => isLesson(level) && !done?.[level.id]);
  return mapOf(order, (next || order.at(-1))?.chapter ?? null);
}

// The map is a small town (the person, 2026-12-11: 「地圖上是一個一個building, 有道路, 2D 排列, 要移動到這個building 門口才能進去」).
// Metres; x east, z south; the camera first looks north from the mat. Every way is a red-brick walkway (2026-12-15: 「不要柏油，
// 全部都要紅磚步道」), wide enough to go up and down, a sidewalk on each side.
// Issue 1285 (「重新規劃紅磚道，把building 轉90%門開在東西方向」, then 「不是，四個橫+一個中豎」「瑜伽墊在城市的正中央」「照草圖做」):
// the mat in the middle of the town, on a small square on the middle street (x across the town, z = 0); four streets cross
// it from the land to the sea (along z), two on each side, the houses in four rows along both their sides, every door on
// its street; the last rows stand on the sand as before. The two on the hill's side are the town's (block 0), the two on the
// other side 我的街區 (issue 1070, block TOWN.left). The words for the directions are turned with it (play-motion.js COMPASS:
// the sea is the east). The houses stand apart (issue 847): 5.4 m from front to front across a street, 1.8 m side by side.
// Issue 1311 (「把紅磚道變窄」「16+16放進一個螢幕，還看得清楚」): walkways 3 m (were 5), the blocks pulled in to the mat (streets at
// 7.6 and 24.6, the other block 32.2 m west; were 9, 27 and 36), 4.4 m between the backs of the houses (were 6.2), so the
// 32 houses take 62 m across (were 69); the car's road stays.
const STREET = 3, SIDE = .7, GAP = 1.2, HOUSE = Object.freeze({ w: 4.4, d: 3.6, h: 3 });
export const TOWN = Object.freeze({
  road: 6,                          // the square round the mat, on the middle street
  street: STREET,                   // a walkway's width
  side: SIDE,                       // a sidewalk's width, on both sides of every walkway
  streets: Object.freeze([0]),      // z of the middle street, through the mat, from the car's road on one side to the other
  avenues: Object.freeze([7.6, 24.6]),  // x of a block's two streets to the sea (the other block's: TOWN.left + these)
  rows: Object.freeze([12.4, 6.2, -6.2, -12.4]), // z of the houses along them, from the land to the sea (the middle street between the second and the third)
  halfStreet: 37,                   // the middle street runs from x = −37 to 37, kerb to kerb of the car's road
  // 我的街區 (issue 1070: 「要在左邊再建一個16 building 的block」): the same 16 lots, on the other side of the mat.
  left: -32.2,                      // the other block mirrors this one across the mat: −(its near edge + its far edge)
  building: HOUSE,
  gap: GAP,                         // between a walkway's edge and a building's front
  stand: STREET / 2 + SIDE / 2,     // the door's spot (where she must stand): on the sidewalk, this far from the walkway's middle
  reach: .8,                        // she is at a door within this distance of its spot
});
// A house's middle from its main street: half the walkway, the gap and half the house (its depth runs across the street).
const FRONT = STREET / 2 + GAP + HOUSE.d / 2;
/** x of the middle between the backs of the houses of block 0's two streets (the other block's: −BACK); trees, flowers and
 *  lamps stand there (play-decor.js, town-garden.js, play-world.js). */
export const BACK = (TOWN.avenues[0] + TOWN.avenues[1]) / 2;
// Where the streets to the sea end: at the far side of the last row, by the sea; and at the land's end of the first.
const SEA_END = TOWN.rows.at(-1) - HOUSE.w / 2, LAND_END = TOWN.rows[0] + HOUSE.w / 2;
/** The walkways as strips (paving, sidewalks and lamps follow them): { x, z, w (east–west), d (north–south), ns }. */
export const WAYS = Object.freeze([
  ...TOWN.streets.map(z => Object.freeze({ x: 0, z, w: TOWN.halfStreet * 2, d: STREET, ns: false })),
  ...[0, TOWN.left].flatMap(b => TOWN.avenues.map(a => Object.freeze({ x: b + a, z: (LAND_END + SEA_END) / 2, w: STREET, d: LAND_END - SEA_END, ns: true }))),
]);
/** Whether (x, z) is on a walkway (or within `extra` metres of one). */
export const onWay = (x, z, extra = 0) => [...WAYS, APRON].some(w => Math.abs(x - w.x) <= w.w / 2 + extra && Math.abs(z - w.z) <= w.d / 2 + extra);
/** A house's ground, turned the way it faces: { x0, x1, z0, z1 }. */
export const footprint = spot => { const turned = Math.abs(Math.sin(spot.heading)) > .5, hx = (turned ? HOUSE.d : HOUSE.w) / 2, hz = (turned ? HOUSE.w : HOUSE.d) / 2; return { x0: spot.cx - hx, x1: spot.cx + hx, z0: spot.cz - hz, z1: spot.cz + hz }; };
/** The square round the mat, on the middle street. */
export const APRON = Object.freeze({ x: 0, z: 0, w: TOWN.road, d: TOWN.road, ns: true });
/** Lines along both sides of every walkway, o metres from its middle, broken where another walkway (or the mat's) meets it:
 *  its curbs, its sidewalks. → [[x0, z0, x1, z1], …] */
export function wayEdges(o) {
  const out = [], all = [...WAYS, APRON];
  for (const w of WAYS) for (const s of [-1, 1]) {
    const c = w.ns ? w.x + s * o : w.z + s * o, from = w.ns ? w.z - w.d / 2 : w.x - w.w / 2, to = w.ns ? w.z + w.d / 2 : w.x + w.w / 2;
    const cuts = all.filter(r => r !== w && (w.ns ? Math.abs(c - r.x) < r.w / 2 : Math.abs(c - r.z) < r.d / 2)).map(r => (w.ns ? [r.z - r.d / 2, r.z + r.d / 2] : [r.x - r.w / 2, r.x + r.w / 2])).sort((p, q) => p[0] - q[0]);
    let a = from; for (const [c0, c1] of [...cuts, [to, to]]) { const b = Math.min(c0, to); if (b - a > .2) out.push(w.ns ? [c, a, c, b] : [a, c, b, c]); a = Math.max(a, c1); }
  }
  return out;
}
// The order lots fill: the street nearer the mat first, the rows by the middle street first. [avenue, side, row]; side −1: on the −x side.
const SLOTS = Object.freeze([0, 1].flatMap(a => [1, 2, 0, 3].flatMap(row => [-1, 1].map(side => [a, side, row]))));
export const GATES_PER_MAP = SLOTS.length;
/** Where a point in front of a house (its local x across the front, z out of the door) lies in the town. */
export const onLot = (spot, x, z) => { const c = Math.cos(spot.heading), s = Math.sin(spot.heading); return { x: spot.cx + x * c + z * s, z: spot.cz - x * s + z * c }; };
// The order buildings are given out: from the slots (inner columns first), each next level takes the first free one at least
// MIN_WALK metres of walking from the one before (from the mat for the first), so no two levels in a row stand side by side
// (the person, 2026-12-11: 「每個大門不要相鄰，這樣才有走的時間」). None far enough: the farthest.
export const MIN_WALK = 20;
// The town's middle (issue 1220: 「核心的四個 building 一個是瑜伽、cosplay、建設公司、第四個是廣告公司、其它的都放外圍」): the four
// lots of the street nearer the mat beside the middle street are for the levels marked core (the yoga hall is one). Those stand
// there and nothing else does while another lot is free: a middle lot no core level takes stays empty.
const MIDDLE = [TOWN.rows.length / 2 - 1, TOWN.rows.length / 2];
const isCore = (spot, block) => block === 0 && spot.inner && MIDDLE.includes(spot.row);
const spotOf = ([a, side, row], block = 0) => {
  const ax = block + TOWN.avenues[a], z = TOWN.rows[row];
  // x, z: the door's spot on the sidewalk; cx, cz: the building's middle; heading: the way its front faces (π/2 east, −π/2 west);
  // out: the walkway's middle before the door; sea: the row by the sea (north, across the north street).
  return Object.freeze({ x: ax + side * TOWN.stand, z, cx: ax + side * FRONT, cz: z, heading: side < 0 ? Math.PI / 2 : -Math.PI / 2, out: Object.freeze([ax, z]), row, inner: a === 0 /* on the street nearer the mat */, sea: row === TOWN.rows.length - 1, block });
};
// Where the sand begins: just behind the last row (the person, 2026-12-12: 「地图改成在海边，沙滩排球馆在海边的第一排」; issue 1285: 「海邊還可以照舊」).
export const SHORE_Z = SEA_END - .4;
const SPOTS = Object.freeze(SLOTS.map(slot => spotOf(slot))), LEFT_SPOTS = Object.freeze(SLOTS.map(slot => spotOf(slot, TOWN.left)));
/** The middles of the town and of the block west of it (issue 1070). */
export const BLOCKS = Object.freeze([0, TOWN.left]);
export const SEAFRONT = SPOTS.filter(spot => spot.sea).length;
// wants[i] === 'hill': level i stands on the hill in the east, no lot of the town (level data: hill: true; hill.js).
// wants[i] === 'sea': level i stands in the row by the sea (level data: seafront: true).
// wants[i] = { lot: n }: level i stands on lot n for good (a player's own: 「新房子就是選一個空地蓋」); lot n is where the n-th
// level would stand on a block without them (lotsOf), so nothing moves when the lots came.
const LAID = new Map(); // the same lots for the same asking: they are worked out once
export function gateSpots(count, wants = [], block = 0) {
  const key = JSON.stringify([count, wants, block]); if (!LAID.has(key)) LAID.set(key, layGates(count, wants, block)); return LAID.get(key);
}
function layGates(count, wants, block) {
  if (count > GATES_PER_MAP) throw new Error(`A map holds ${GATES_PER_MAP} gates; this chapter needs ${count}: split it`);
  if (wants.filter(w => w === 'sea').length > SEAFRONT) throw new Error(`Only ${SEAFRONT} buildings stand on the sea`);
  const free = [...(block ? LEFT_SPOTS : SPOTS)], out = [], fixed = k => (Number.isInteger(wants[k]?.lot) ? lotsOf(block)[wants[k].lot] : null);
  for (let k = 0; k < count; k++) { const s = fixed(k); if (s && free.includes(s)) free.splice(free.indexOf(s), 1); }
  let from = { x: 0, z: 0 };
  for (let k = 0; k < count; k++) {
    if (fixed(k)) { out.push(fixed(k)); continue; }
    if (wants[k] === 'hill') { out.push(HILL_SPOT); continue; }
    // A level that wants the sea takes a lot by the sea; the others leave enough of them for the sea levels still to come.
    const seaLeft = wants.slice(k + 1).filter(w => w === 'sea').length;
    const ok = spot => wants[k] === 'sea' ? spot.sea : !spot.sea || free.filter(f => f.sea).length > seaLeft;
    // A core level (the hall too) takes a middle lot of the town; the others an outer one while there is one.
    const core = wants[k] === 'core' || wants[k] === 'hall', middle = free.filter(ok).filter(spot => isCore(spot, block));
    let can = core && middle.length ? middle : free.filter(ok).filter(spot => !isCore(spot, block));
    if (!can.length) can = free.filter(ok);
    // The sea level stays in an inner column (on screen on an upright phone), even if that is a shorter walk.
    if (wants[k] === 'sea' && can.some(spot => spot.inner)) can = can.filter(spot => spot.inner);
    // The yoga hall (第 1 關) stands nearest the mat of the middle lots: she comes out of it onto the map; a block's first house
    // that is no core level ('first', the first of 我的街區, issue 1069) nearest the mat of all. The levels after it are laid out from there.
    if (wants[k] === 'hall' || wants[k] === 'first') { const near = can.reduce((best, spot) => (walkLength({ x: 0, z: 0 }, spot) < walkLength({ x: 0, z: 0 }, best) ? spot : best)); free.splice(free.indexOf(near), 1); out.push(near); from = near; continue; } // the next is laid out from it
    // Of the lots far enough, the one with the fewest far-enough lots left round it (one street holds them all, issue 1285: so the last ones still find one).
    const far = (a, b) => walkLength(a, b) >= MIN_WALK, left = spot => free.filter(f => f !== spot && far(spot, f)).length;
    let pick = can.filter(spot => far(from, spot)).reduce((best, spot) => (!best || left(spot) < left(best) ? spot : best), null);
    if (core) pick = can[0];
    if (!pick) pick = can.reduce((best, spot) => (walkLength(from, spot) > walkLength(from, best) ? spot : best));
    free.splice(free.indexOf(pick), 1); out.push(pick); from = pick;
  }
  return Object.freeze(out);
}

const lots = new Map();
/** A block's lots in a lasting order: where its levels stand, one after another, when none has a lot of its own. */
export const lotsOf = block => { if (!lots.has(block)) lots.set(block, gateSpots(GATES_PER_MAP, ['hall'], block)); return lots.get(block); };

// Whether the straight line a–b passes no house of either block (with a hand's breadth round it).
let HOUSES = null;
function clear(a, b) {
  HOUSES ??= [...SPOTS, ...LEFT_SPOTS].map(footprint);
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .1)), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
  return HOUSES.every(f => { if (x1 < f.x0 - .25 || x0 > f.x1 + .25 || z1 < f.z0 - .25 || z0 > f.z1 + .25) return true; for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (x > f.x0 - .25 && x < f.x1 + .25 && z > f.z0 - .25 && z < f.z1 + .25) return false; } return true; });
}
/** Is (x, z) in a house of either block, or nearer to its walls than `near` metres? */
export function inHouse(x, z, near = 0) { HOUSES ??= [...SPOTS, ...LEFT_SPOTS].map(footprint); return HOUSES.some(f => x > f.x0 - near && x < f.x1 + near && z > f.z0 - near && z < f.z1 + near); }
// The walkways as a graph: the crossings, and the streets' ends.
const WEST = -TOWN.halfStreet, EAST = TOWN.halfStreet;
const LINES = WAYS.map(w => (w.ns ? [[w.x, w.z + w.d / 2], [w.x, w.z - w.d / 2]] : [[w.x - w.w / 2, w.z], [w.x + w.w / 2, w.z]]));
/** The point of the walkways' middle lines nearest (x, z), and the line it is on. */
export function nearestWay(x, z) {
  let best = null;
  LINES.forEach(([a, b], line) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), p = [a[0] + t * dx, a[1] + t * dz], d = Math.hypot(p[0] - x, p[1] - z); if (!best || d < best.d - 1e-9) best = { p, d, line }; });
  return best;
}
// The streets' ends, and where two cross (the middle street crosses the four).
const crossing = ([a, b], [c, d]) => { const x = a[0] === b[0] ? a[0] : c[0] === d[0] ? c[0] : null, z = a[1] === b[1] ? a[1] : c[1] === d[1] ? c[1] : null; if (x === null || z === null) return null; const inside = ([p, q]) => x >= Math.min(p[0], q[0]) - 1e-6 && x <= Math.max(p[0], q[0]) + 1e-6 && z >= Math.min(p[1], q[1]) - 1e-6 && z <= Math.max(p[1], q[1]) + 1e-6; return inside([a, b]) && inside([c, d]) ? [x, z] : null; };
const NODES = (() => { const n = [], add = p => { if (p && !n.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) n.push(p); }; for (const [a, b] of LINES) { add(a); add(b); } LINES.forEach((l, i) => LINES.slice(i + 1).forEach(m => add(crossing(l, m)))); return n; })();
const onLine = (line, p) => { const [a, b] = LINES[line]; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-6 && p[0] >= Math.min(a[0], b[0]) - 1e-6 && p[0] <= Math.max(a[0], b[0]) + 1e-6 && p[1] >= Math.min(a[1], b[1]) - 1e-6 && p[1] <= Math.max(a[1], b[1]) + 1e-6; };
// The shortest way along the walkways from one point on them to another: the crossings in between.
function along(from, to) {
  const pts = [from.p, to.p, ...NODES], lines = p => LINES.map((_, i) => i).filter(i => onLine(i, p)), n = pts.length, dist = Array(n).fill(Infinity), prev = Array(n).fill(-1), done = Array(n).fill(false);
  const link = (i, j) => lines(pts[i]).some(l => onLine(l, pts[j]));
  dist[0] = 0;
  for (;;) { let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0 || u === 1) break; done[u] = true;
    for (let v = 0; v < n; v++) if (!done[v] && v !== u && link(u, v)) { const d = dist[u] + Math.hypot(pts[v][0] - pts[u][0], pts[v][1] - pts[u][1]); if (d < dist[v] - 1e-9) { dist[v] = d; prev[v] = u; } } }
  const way = []; for (let v = 1; v >= 0; v = prev[v]) way.unshift(pts[v]); return way;
}
// The hill on foot (issue 1366: 「要可以走路上山」): up the road the taxi takes, from where it leaves the car's road to the top,
// a point every UP_EVERY samples; up there it is open. Her height on it is the road's (hill.js groundAt).
const UP_EVERY = 4, UP_TOP = ROAD_UP.samples.findIndex(([x, z]) => onHill({ x, z }));
const UP_WAY = Object.freeze(ROAD_UP.samples.slice(0, UP_TOP + 1).filter((_, i) => i % UP_EVERY === 0 || i === UP_TOP).map(([x, z]) => Object.freeze([x, z])));
/** How far up that road she is: the nearest of its points, 0 at its foot and off it. */
const upTheRoad = ({ x, z }) => { if (!onRoadUp(x, z)) return 0; const far = UP_WAY.map(([a, b]) => Math.hypot(a - x, b - z)); return far.indexOf(Math.min(...far)); };
/** Her way to a spot (a door, a taxi stop, a kitten, the tower): onto the nearest walkway, along the walkways, off it to the
 *  spot; to the hill and down from it, along the road up. Sent elsewhere halfway up: along the road from there (a straight line
 *  to the town ended at the edge of where she may walk, and she stood between the houses, at no door). */
export function routeTo(from, spot) {
  const up = Boolean(spot.hill) || onHill(spot), there = onHill(from), foot = { x: UP_WAY[0][0], z: UP_WAY[0][1] };
  if (up && there) return [[spot.x, spot.z]]; // up there it is open
  const half = there ? 0 : upTheRoad(from);
  if (half) return up ? [...UP_WAY.slice(half + 1), [spot.x, spot.z]] : [...UP_WAY.slice(0, half).reverse(), ...routeTo(foot, spot)];
  if (up) return [...routeTo(from, foot), ...UP_WAY.slice(1), [spot.x, spot.z]];
  if (there) return [...[...UP_WAY].reverse(), ...routeTo(foot, spot)];
  const points = [], near = STREET / 2 + .6;
  // Out on the car's road beside the town (got out of the taxi, issue 864): along it to the end of the nearest street first, not
  // straight through the houses.
  let at = { x: from.x, z: from.z };
  if (from.x > EAST + near || from.x < WEST - near) { const z = TOWN.streets.reduce((a, b) => (Math.abs(b - from.z) < Math.abs(a - from.z) ? b : a)); points.push([from.x, z]); at = { x: from.x, z }; }
  // Onto the nearest walkway she can reach in a straight line, past no house; none: straight to the nearest street first.
  const reach = (x, z) => LINES.map((_, line) => line).map(line => { const [a, b] = LINES[line], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), p = [a[0] + t * dx, a[1] + t * dz]; return { p, d: Math.hypot(p[0] - x, p[1] - z), line }; })
    .sort((p, q) => p.d - q.d).find(w => clear([x, z], w.p));
  let start = reach(at.x, at.z);
  if (!start) { const z = TOWN.streets.reduce((a, b) => (Math.abs(b - at.z) < Math.abs(a - at.z) ? b : a)); points.push([at.x, z]); start = nearestWay(at.x, z); }
  const target = spot.out ? nearestWay(spot.out[0], spot.out[1]) : reach(spot.x, spot.z) || nearestWay(spot.x, spot.z);
  points.push(...along(start, target), [spot.x, spot.z]);
  let last = [from.x, from.z];
  return points.filter(p => { const far = Math.hypot(p[0] - last[0], p[1] - last[1]) > .05; if (far) last = p; return far; });
}
export const walkLength = (from, spot) => { let at = [from.x, from.z], m = 0; for (const p of routeTo(from, spot)) { m += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return m; };
/** The walkway's middle before a place on it: where she stands as she comes out of a door. */
export const doorFront = spot => (spot.out ? { x: spot.out[0], z: spot.out[1] } : { x: spot.x, z: spot.z });

/** The chapter whose map a chapter is drawn on: a chapter with a block of its own (我的街區, issue 1070) stands beside the one before it. */
export function mapOf(order, chapterId) {
  let index = order.find(level => level.chapter === chapterId)?.chapterIndex;
  if (index == null) return chapterId;
  while (index > 0 && order.find(level => level.chapterIndex === index)?.block) index--;
  return order.find(level => level.chapterIndex === index)?.chapter ?? chapterId;
}

// A chapter's map: its levels with gate places, open / done, and the door to the next chapter; the chapters with a block of
// their own after it stand beside it, on the same map (issue 1070). A block's first building stands nearest the mat, where she comes
// onto the map (the yoga hall in the town; the first house of 我的街區, issue 1069).
export function chapterMap(order, chapterId, done, options) {
  const host = mapOf(order, chapterId), first = order.find(level => level.chapter === host)?.chapterIndex ?? -1;
  let last = first; while (order.some(level => level.chapterIndex === last + 1 && level.block)) last++;
  const nextChapter = order.find(level => level.chapterIndex === last + 1)?.chapter ?? null, gates = [];
  let doorSpot = null;
  for (let index = first; index <= last; index++) {
    const levels = order.filter(level => level.chapterIndex === index), block = levels[0]?.block || 0, door = index === first && nextChapter;
    const spots = gateSpots(levels.length + (door ? 1 : 0), levels.map((level, i) => (Number.isInteger(level.lot) ? { lot: level.lot } : level.hill ? 'hill' : level.seafront ? 'sea' : level.kind === 'hall' || (i === 0 && level.core) ? 'hall' : i === 0 ? 'first' : level.core ? 'core' : null)), block);
    levels.forEach((level, i) => gates.push(Object.freeze({ ...level, spot: spots[i], open: isOpen(order, done, order.indexOf(level), options), done: Boolean(done?.[level.id]) })));
    if (door) doorSpot = spots.at(-1);
  }
  return Object.freeze({
    chapter: host,
    gates: Object.freeze(gates),
    door: nextChapter ? Object.freeze({ chapter: nextChapter, spot: doorSpot, open: isOpen(order, done, order.findIndex(l => l.chapter === nextChapter), options) }) : null,
  });
}

/** Where the two blocks' houses stand, all of them (issues 1311, 1299): { x0, x1, z0, z1, middle: [x, 0, z] } in the town's metres.
 *  What a view of the whole town must show: out of a building (play-mode.js), from the tower (flow/overlook.js). */
export const HOUSE_EXTENT = (() => {
  const lots = [...SPOTS, ...LEFT_SPOTS].map(footprint), x0 = Math.min(...lots.map(f => f.x0)), x1 = Math.max(...lots.map(f => f.x1)), z0 = Math.min(...lots.map(f => f.z0)), z1 = Math.max(...lots.map(f => f.z1));
  return Object.freeze({ x0, x1, z0, z1, middle: Object.freeze([(x0 + x1) / 2, 0, (z0 + z1) / 2]) });
})();
