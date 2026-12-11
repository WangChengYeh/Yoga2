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

// Gate places on a chapter's map (metres; x east, z south): beside the paths, east first, then
// south, then west (north stays open: the camera first looks that way). One more spot after the
// last gate holds the door to the next chapter.
export const GATE = Object.freeze({ first: 6, spacing: 4.5, last: 21, beside: 1.8 });
// [dx, dz, side]: the arm's direction and which side of the path its gates stand on (chosen
// so every gate is at least 2.5 m from the map's trees and stones; tests/levels.test.js checks).
export const ARMS = Object.freeze([[1, 0, 1], [0, 1, 1], [-1, 0, -1]]);
export const GATES_PER_MAP = ARMS.length * (Math.floor((GATE.last - GATE.first) / GATE.spacing) + 1);
export function gateSpots(count) {
  if (count > GATES_PER_MAP) throw new Error(`A map holds ${GATES_PER_MAP} gates; this chapter needs ${count}: split it`);
  const perArm = GATES_PER_MAP / ARMS.length, spots = [];
  for (let i = 0; i < count; i++) {
    const [dx, dz, side] = ARMS[Math.floor(i / perArm)], along = GATE.first + (i % perArm) * GATE.spacing;
    // Beside the path; the gate faces the path.
    const x = dx * along - dz * GATE.beside * side, z = dz * along + dx * GATE.beside * side;
    spots.push(Object.freeze({ x, z, heading: Math.atan2(-(x - dx * along), -(z - dz * along)) }));
  }
  return Object.freeze(spots);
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
