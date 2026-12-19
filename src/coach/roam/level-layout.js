// Pure functions over the level data: numbers, chapters, gate places, what is open.
// They take the data as arguments, so the tests can run them on 100 made-up levels.

import { HILL_SPOT } from './hill.js?v=0.19.18';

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

// The map is a small town (the person, 2026-12-11: 「地圖上是一個一個building, 有道路, 2D 排列,
// 要移動到這個building 門口才能進去」): an avenue from the mat northwards (x = 0) and streets
// across it; a building per level on a lot beside a street, its door on the street. Metres;
// x east, z south; the camera first looks north, up the avenue.
// Every way in the town is a red-brick walkway (the person, 2026-12-15: 「不要柏油，全部都要紅磚步道」); the
// streets across the avenue are wide enough to go up and down (「把街道擴張到可以來回」), a sidewalk on each side. The houses
// stand apart (issue 847, 「房子跟房子距離太近」): 8.2 m from front to front across a street, so the camera that shows her at a
// door stands in the street (it stood inside the house over there when that was 5.2 m); 1.8 m side by side, 2 m back to back.
const STREET = 5, SIDE = .7;
export const TOWN = Object.freeze({
  road: 2.4,                        // the avenue's width (a walkway)
  street: STREET,                   // a street's width (a walkway)
  side: SIDE,                       // a sidewalk's width, on both sides of the avenue and the streets
  streets: Object.freeze([-9.6, -27]), // z of each street (east–west); the avenue joins them to the mat
  halfStreet: 15,                   // streets run from x = -15 to 15
  lots: Object.freeze([-11.4, -5.2, 5.2, 11.4]), // x of the buildings along a street (from its block's avenue)
  // The block west of the town (issue 1070: 「要在左邊再建一個16 building 的block, 所有建設公司新增的都在左邊」): the same 16 lots
  // round its own avenue at this x; the streets run on from the town into it, and the car's road goes round both (road.js).
  left: -36,
  building: Object.freeze({ w: 4.4, d: 3.6, h: 3 }),
  gap: 1.6,                         // between the road's edge and a building's front
  stand: STREET / 2 + SIDE / 2,     // the door's spot (where she must stand): on the sidewalk, this far from the street's middle
  reach: .8,                        // she is at a door within this distance of its spot
});
// The order lots fill: the two columns beside the avenue first (each row left to right, from the
// mat northwards: the near street's south then north side, then the far street's), then the outer
// columns the same way, so a chapter's first levels all show on an upright phone.
// [street, side, lot]; side -1 = north of the street (its door faces the camera's first view).
const ROWS = [[0, 1], [0, -1], [1, 1], [1, -1]];
const SLOTS = Object.freeze([[1, 2], [0, 3]].flatMap(lots => ROWS.flatMap(([street, side]) => lots.map(lot => [street, side, lot]))));
export const GATES_PER_MAP = SLOTS.length;
// Out of a door she faces along its street, to its farther end (issue 1282: 「門出來應該轉90度延著主街，這樣Zoom out 才會整個城市
// 放入手機」): the town is long east–west (with the west block), so the camera behind her, drawn out, has all of it on an upright
// phone; facing the door's way she looked across the street at the house in front. heading: 0 is +z (south), π/2 east.
export const TOWN_ENDS = Object.freeze({ west: TOWN.left + TOWN.lots[0], east: TOWN.lots.at(-1) });
export const alongStreet = x => (x - TOWN_ENDS.west > TOWN_ENDS.east - x ? -Math.PI / 2 : Math.PI / 2);
// The order buildings are given out: from the slots (inner columns first), each next level takes
// the first free one at least MIN_WALK metres of road from the one before (from the mat for the
// first), so no two levels in a row stand side by side and there is time to walk (the person,
// 2026-12-11: 「每個大門不要相鄰，這樣才有走的時間」). None far enough: the farthest.
export const MIN_WALK = 20;
// The town's middle (issue 1220, the person: 「16個building, 核心的四個 building 一個是瑜伽、cosplay、建設公司、第四個是廣告公司、
// 其它的都放外圍、廣告公司之後再做」): of its 4 × 4 lots the 2 × 2 in the middle, the inner columns of the near street's north
// side and the far street's south side, are for the levels marked core (level data: core: true; the yoga hall is one).
// Those stand there and nothing else does while an outer lot is free: a middle lot no core level takes stays empty.
const CORE_SLOTS = [[0, -1], [1, 1]].flatMap(([street, side]) => [1, 2].map(lot => [street, side, lot]));
const isCore = (spot, block) => block === 0 && CORE_SLOTS.some(([street, side, lot]) => spot.street === TOWN.streets[street] && spot.z === TOWN.streets[street] + side * TOWN.stand && spot.x === TOWN.lots[lot]);
const spotOf = ([street, side, lot], block = 0) => {
  const { street: road, building, gap, stand } = TOWN, x = block + TOWN.lots[lot], sz = TOWN.streets[street];
  // x, z: the door's spot on the street; cx, cz: the building's middle; heading: the way its front faces.
  // sea: the first row on the sea (north of the far street; the sea lies behind it, play-world.js).
  return Object.freeze({ x, z: sz + side * stand, cx: x, cz: sz + side * (road / 2 + gap + building.d / 2), heading: side < 0 ? 0 : Math.PI, street: sz, sea: street === TOWN.streets.length - 1 && side < 0, block });
};
// Where the sand begins: just behind the seafront buildings (the person, 2026-12-12: 「地图改成在海边，
// 沙滩排球馆在海边的第一排」).
export const SHORE_Z = TOWN.streets.at(-1) - TOWN.street / 2 - TOWN.gap - TOWN.building.d - .4;
export const walkLength = (from, spot) => { let at = [from.x, from.z], m = 0; for (const p of routeTo(from, spot)) { m += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return m; };
const SPOTS = Object.freeze(SLOTS.map(slot => spotOf(slot))), LEFT_SPOTS = Object.freeze(SLOTS.map(slot => spotOf(slot, TOWN.left)));
/** The x of the avenue of the block x stands in (the town's, or the one to its west). */
/** The avenues' x: the town's and the block west of it (issue 1070). */
export const BLOCKS = Object.freeze([0, TOWN.left]);
export const blockAt = x => (x < TOWN.left / 2 ? TOWN.left : 0);
export const SEAFRONT = SPOTS.filter(spot => spot.sea).length;
// wants[i] === 'hill': level i stands on the hill in the east, no lot of the town (level data: hill: true; hill.js).
// wants[i] === 'sea': level i stands in the first row on the sea (level data: seafront: true).
// wants[i] = { lot: n }: level i stands on lot n for good (a player's own, the person: 「新房子就是選一個空地蓋」); lot n is
// where the n-th level would stand on a block without them (lotsOf), so nothing moves when the lots came.
export function gateSpots(count, wants = [], block = 0) {
  if (count > GATES_PER_MAP) throw new Error(`A map holds ${GATES_PER_MAP} gates; this chapter needs ${count}: split it`);
  if (wants.filter(w => w === 'sea').length > SEAFRONT) throw new Error(`Only ${SEAFRONT} buildings stand on the sea`);
  const free = [...(block ? LEFT_SPOTS : SPOTS)], out = [], fixed = k => (Number.isInteger(wants[k]?.lot) ? lotsOf(block)[wants[k].lot] : null);
  for (let k = 0; k < count; k++) { const s = fixed(k); if (s && free.includes(s)) free.splice(free.indexOf(s), 1); }
  let from = { x: 0, z: 0 };
  for (let k = 0; k < count; k++) {
    if (fixed(k)) { out.push(fixed(k)); continue; }
    if (wants[k] === 'hill') { out.push(HILL_SPOT); continue; }
    // A level that wants the sea takes a seafront lot; the others leave enough of them for the sea levels still to come.
    const seaLeft = wants.slice(k + 1).filter(w => w === 'sea').length;
    const ok = spot => wants[k] === 'sea' ? spot.sea : !spot.sea || free.filter(f => f.sea).length > seaLeft;
    // A core level (the hall too) takes a middle lot of the town; the others an outer one while there is one.
    const core = wants[k] === 'core' || wants[k] === 'hall', middle = free.filter(ok).filter(spot => isCore(spot, block));
    let can = core && middle.length ? middle : free.filter(ok).filter(spot => !isCore(spot, block));
    if (!can.length) can = free.filter(ok);
    // The sea level stays beside the avenue (on screen on an upright phone), even if that is a shorter walk.
    if (wants[k] === 'sea' && can.some(spot => Math.abs(spot.x) < TOWN.lots.at(-1))) can = can.filter(spot => Math.abs(spot.x) < TOWN.lots.at(-1));
    // The yoga hall (第 1 關) stands nearest the mat: she comes out of it onto the map; the levels
    // after it are laid out from the mat as before.
    if (wants[k] === 'hall') { const near = can.reduce((best, spot) => (walkLength({ x: 0, z: 0 }, spot) < walkLength({ x: 0, z: 0 }, best) ? spot : best)); free.splice(free.indexOf(near), 1); out.push(near); continue; }
    let pick = can.find(spot => walkLength(from, spot) >= MIN_WALK);
    if (core) pick = can[0];
    if (!pick) pick = can.reduce((best, spot) => (walkLength(from, spot) > walkLength(from, best) ? spot : best));
    free.splice(free.indexOf(pick), 1); out.push(pick); from = pick;
  }
  return Object.freeze(out);
}

const lots = new Map();
/** A block's lots in a lasting order: where its levels stand, one after another, when none has a lot of its own. */
export const lotsOf = block => { if (!lots.has(block)) lots.set(block, gateSpots(GATES_PER_MAP, ['hall'], block)); return lots.get(block); };

export function routeTo(from, spot) {
  if (spot.hill) return [[spot.x, spot.z]]; // up there it is open; from the town the taxi brings her (play-mode.js goTo)
  const near = TOWN.road / 2 + .6, across = TOWN.street / 2 + .6, points = [], west = TOWN.left - TOWN.halfStreet, east = TOWN.halfStreet;
  // Out on the car's road beside the town (got out of the taxi, issue 864): along it to the end of the nearest street,
  // not straight through the houses. South of the houses the way to the avenue is open.
  if ((from.x > east + near || from.x < west - near) && from.z < TOWN.streets[0] + TOWN.street / 2 + TOWN.gap + TOWN.building.d) {
    const z = TOWN.streets.reduce((a, b) => (Math.abs(b - from.z) < Math.abs(a - from.z) ? b : a)), end = [from.x > 0 ? east : west, z];
    return [[from.x, z], end, ...routeTo({ x: end[0], z }, spot)].filter((p, i, all) => { const was = i ? all[i - 1] : [from.x, from.z]; return Math.hypot(p[0] - was[0], p[1] - was[1]) > .05; });
  }
  // The streets run on through both blocks (issue 1070); each block has its avenue up from the south.
  const avenue = blockAt(from.x);
  const onStreet = TOWN.streets.find(z => Math.abs(from.z - z) < across && from.x <= east + near && from.x >= west - near);
  const onAvenue = Math.abs(from.x - avenue) < near && from.z < near && from.z > TOWN.streets.at(-1) - across;
  // Off the street's middle (at a door): back to the middle first, so she does not cut past other doors.
  if (onStreet != null && Math.abs(from.z - onStreet) > .3) points.push([from.x, onStreet]);
  if (onStreet !== spot.street) {
    // To her block's avenue first (along her street, or straight across), then up or down it.
    if (!onAvenue) points.push([avenue, onStreet ?? from.z]);
    points.push([avenue, spot.street]);
  }
  points.push([spot.x, spot.street], [spot.x, spot.z]);
  let last = [from.x, from.z];
  return points.filter(p => { const far = Math.hypot(p[0] - last[0], p[1] - last[1]) > .05; if (far) last = p; return far; });
}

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
    const spots = gateSpots(levels.length + (door ? 1 : 0), levels.map((level, i) => (Number.isInteger(level.lot) ? { lot: level.lot } : level.hill ? 'hill' : level.seafront ? 'sea' : level.kind === 'hall' || i === 0 ? 'hall' : level.core ? 'core' : null)), block);
    levels.forEach((level, i) => gates.push(Object.freeze({ ...level, spot: spots[i], open: isOpen(order, done, order.indexOf(level), options), done: Boolean(done?.[level.id]) })));
    if (door) doorSpot = spots.at(-1);
  }
  return Object.freeze({
    chapter: host,
    gates: Object.freeze(gates),
    door: nextChapter ? Object.freeze({ chapter: nextChapter, spot: doorSpot, open: isOpen(order, done, order.findIndex(l => l.chapter === nextChapter), options) }) : null,
  });
}
