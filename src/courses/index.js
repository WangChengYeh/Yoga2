// Every lesson and course of the app. To add one, put its file next to the others
// and list it here (README.md in this folder says what a file holds).
import reach from './lessons/reach.js?v=0.15.10';
import side from './lessons/side.js?v=0.15.10';
import open from './lessons/open.js?v=0.15.10';
import cactus from './lessons/cactus.js?v=0.15.10';
import alternate from './lessons/alternate.js?v=0.15.10';
import star from './lessons/star.js?v=0.15.10';
import basic from './basic.js?v=0.15.10';
import basic2 from './basic2.js?v=0.15.10';

// The order here is the order on the page and in voice commands (課程一, 課程二, …).
export const COURSES = Object.freeze([basic, basic2]);
export const ALL_LESSONS = Object.freeze(Object.fromEntries([reach, side, open, cactus, alternate, star].map((l) => [l.id, l])));

for (const course of COURSES) for (const id of course.lessons)
  if (!ALL_LESSONS[id]) throw new Error(`Course ${course.id} lists an unknown lesson: ${id}`);
if (new Set(COURSES.map((c) => c.id)).size !== COURSES.length) throw new Error('Two courses share an id');
