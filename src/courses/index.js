// Every built-in lesson and course of the app. Code lessons: put the file in lessons/ and list it
// here. Course packs (text, packs/, README.md 課程包): list the pack in BUILT_IN_PACKS; a pack a
// person uploads with the same id replaces it (course.js).
import reach from './lessons/reach.js?v=0.17.100';
import side from './lessons/side.js?v=0.17.100';
import open from './lessons/open.js?v=0.17.100';
import cactus from './lessons/cactus.js?v=0.17.100';
import alternate from './lessons/alternate.js?v=0.17.100';
import star from './lessons/star.js?v=0.17.100';
import armCircles from './lessons/arm-circles.js?v=0.17.100';
import forearmTurn from './lessons/forearm-turn.js?v=0.17.100';
import lunge from './lessons/lunge.js?v=0.17.100';
import reachBehind from './lessons/reach-behind.js?v=0.17.100';
import wideFold from './lessons/wide-fold.js?v=0.17.100';
import basic from './basic.js?v=0.17.100';
import basic2 from './basic2.js?v=0.17.100';
import training from './training.js?v=0.17.100';
import yoga1Standing from './packs/yoga1-standing.js?v=0.17.100';
import { readPack } from './pack.js?v=0.17.100';

export const BUILT_IN_PACKS = Object.freeze([yoga1Standing]);
// The packs as read: { id, name, lessons, courses } (course.js swaps in uploaded ones).
export const PACKS = Object.freeze(BUILT_IN_PACKS.map((p) => readPack(p)));
const packs = PACKS;

// The order here is the order on the page and in voice commands (課程一, 課程二, …).
// Code courses first, then each pack's courses.
export const COURSES = Object.freeze([basic, basic2, training, ...packs.flatMap((p) => p.courses)]);
export const ALL_LESSONS = Object.freeze(Object.fromEntries([reach, side, open, cactus, alternate, star, armCircles, forearmTurn, lunge, reachBehind, wideFold, ...packs.flatMap((p) => p.lessons)].map((l) => [l.id, l])));

for (const course of COURSES) for (const id of course.lessons)
  if (!ALL_LESSONS[id]) throw new Error(`Course ${course.id} lists an unknown lesson: ${id}`);
if (new Set(COURSES.map((c) => c.id)).size !== COURSES.length) throw new Error('Two courses share an id');
