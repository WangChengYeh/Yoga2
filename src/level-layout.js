// Pure functions over the level data: numbers, chapters, gate places, what is open.
// They take the data as arguments, so the tests can run them on 100 made-up levels.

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
    order.push(Object.freeze({ ...level, number: order.length + 1, chapter: chapter.id, chapterName: chapter.name, chapterIndex, indexInChapter }));
  }));
  const loose = levels.filter(level => !seen.has(level.id)).map(level => level.id);
  if (loose.length) throw new Error(`Levels in no chapter: ${loose.join(', ')}`);
  return Object.freeze(order);
}

// Open: the first level, and each one after a level that is done (or every level when all is set).
export const isOpen = (order, done, index, { all = false } = {}) => all || index === 0 || Boolean(done?.[order[index - 1]?.id]);

// The chapter to show: the one with the first level not done yet (the last chapter when all are done).
export function currentChapter(order, done) {
  const next = order.find(level => !done?.[level.id]);
  return (next || order.at(-1))?.chapter ?? null;
}

// The map is a small town (the person, 2026-12-11: 「地圖上是一個一個building, 有道路, 2D 排列,
// 要移動到這個building 門口才能進去」): an avenue from the mat northwards (x = 0) and streets
// across it; a building per level on a lot beside a street, its door on the street. Metres;
// x east, z south; the camera first looks north, up the avenue.
export const TOWN = Object.freeze({
  road: 2.4,                        // road width
  streets: Object.freeze([-7, -20]), // z of each street (east–west); the avenue joins them to the mat
  halfStreet: 14,                   // streets run from x = -14 to 14
  lots: Object.freeze([-10, -4.6, 4.6, 10]), // x of the buildings along a street
  building: Object.freeze({ w: 4.4, d: 3.6, h: 3 }),
  gap: .8,                          // between the road's edge and a building's front
  stand: 1.7,                       // the door's spot (where she must stand): this far from the street's middle
  reach: .8,                        // she is at a door within this distance of its spot
});
// The order lots fill: the two columns beside the avenue first (each row left to right, from the
// mat northwards: the near street's south then north side, then the far street's), then the outer
// columns the same way, so a chapter's first levels all show on an upright phone.
// [street, side, lot]; side -1 = north of the street (its door faces the camera's first view).
const ROWS = [[0, 1], [0, -1], [1, 1], [1, -1]];
const SLOTS = Object.freeze([[1, 2], [0, 3]].flatMap(lots => ROWS.flatMap(([street, side]) => lots.map(lot => [street, side, lot]))));
export const GATES_PER_MAP = SLOTS.length;
// The order buildings are given out: from the slots (inner columns first), each next level takes
// the first free one at least MIN_WALK metres of road from the one before (from the mat for the
// first), so no two levels in a row stand side by side and there is time to walk (the person,
// 2026-12-11: 「每個大門不要相鄰，這樣才有走的時間」). None far enough: the farthest.
export const MIN_WALK = 20;
const spotOf = ([street, side, lot]) => {
  const { road, building, gap, stand } = TOWN, x = TOWN.lots[lot], sz = TOWN.streets[street];
  // x, z: the door's spot on the street; cx, cz: the building's middle; heading: the way its front faces.
  return Object.freeze({ x, z: sz + side * stand, cx: x, cz: sz + side * (road / 2 + gap + building.d / 2), heading: side < 0 ? 0 : Math.PI, street: sz });
};
export const walkLength = (from, spot) => { let at = [from.x, from.z], m = 0; for (const p of routeTo(from, spot)) { m += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return m; };
const ORDER = (() => {
  const free = SLOTS.map(spotOf), out = [];
  let from = { x: 0, z: 0 };
  while (free.length) {
    let i = free.findIndex(spot => walkLength(from, spot) >= MIN_WALK);
    if (i < 0) i = free.reduce((best, spot, k) => (walkLength(from, spot) > walkLength(from, free[best]) ? k : best), 0);
    from = free.splice(i, 1)[0]; out.push(from);
  }
  return Object.freeze(out);
})();
export function gateSpots(count) {
  if (count > GATES_PER_MAP) throw new Error(`A map holds ${GATES_PER_MAP} gates; this chapter needs ${count}: split it`);
  return ORDER.slice(0, count);
}

export function routeTo(from, spot) {
  const near = TOWN.road / 2 + .6, points = [];
  const onStreet = TOWN.streets.find(z => Math.abs(from.z - z) < near && Math.abs(from.x) <= TOWN.halfStreet + near);
  const onAvenue = Math.abs(from.x) < near && from.z < near && from.z > TOWN.streets.at(-1) - near;
  // Off the street's middle (at a door): back to the middle first, so she does not cut past other doors.
  if (onStreet != null && Math.abs(from.z - onStreet) > .3) points.push([from.x, onStreet]);
  if (onStreet !== spot.street) {
    // To the avenue first (along her street, or straight across), then up or down it.
    if (!onAvenue) points.push([0, onStreet ?? from.z]);
    points.push([0, spot.street]);
  }
  points.push([spot.x, spot.street], [spot.x, spot.z]);
  let last = [from.x, from.z];
  return points.filter(p => { const far = Math.hypot(p[0] - last[0], p[1] - last[1]) > .05; if (far) last = p; return far; });
}

// A chapter's map: its levels with gate places, open / done, and the door to the next chapter.
export function chapterMap(order, chapterId, done, options) {
  const levels = order.filter(level => level.chapter === chapterId);
  const nextChapter = order.find(level => level.chapterIndex === (levels[0]?.chapterIndex ?? -1) + 1)?.chapter ?? null;
  const spots = gateSpots(levels.length + (nextChapter ? 1 : 0));
  return Object.freeze({
    chapter: chapterId,
    gates: Object.freeze(levels.map((level, i) => Object.freeze({ ...level, spot: spots[i], open: isOpen(order, done, order.indexOf(level), options), done: Boolean(done?.[level.id]) }))),
    door: nextChapter ? Object.freeze({ chapter: nextChapter, spot: spots.at(-1), open: isOpen(order, done, order.findIndex(l => l.chapter === nextChapter), options) }) : null,
  });
}
