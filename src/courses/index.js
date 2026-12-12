// Every lesson and course of the app. To add one, put its file next to the others
// and list it here (README.md in this folder says what a file holds).
import reach from './lessons/reach.js?v=0.16.0';
import side from './lessons/side.js?v=0.16.0';
import open from './lessons/open.js?v=0.16.0';
import cactus from './lessons/cactus.js?v=0.16.0';
import alternate from './lessons/alternate.js?v=0.16.0';
import star from './lessons/star.js?v=0.16.0';
import y1_mountain from './lessons/y1-mountain.js?v=0.16.0';
import y1_morning_sun from './lessons/y1-morning-sun.js?v=0.16.0';
import y1_fold from './lessons/y1-fold.js?v=0.16.0';
import y1_fold_flex from './lessons/y1-fold-flex.js?v=0.16.0';
import y1_evening from './lessons/y1-evening.js?v=0.16.0';
import y1_deep_fold from './lessons/y1-deep-fold.js?v=0.16.0';
import y1_twist from './lessons/y1-twist.js?v=0.16.0';
import y1_twist_both from './lessons/y1-twist-both.js?v=0.16.0';
import y1_twist_deep from './lessons/y1-twist-deep.js?v=0.16.0';
import y1_squat from './lessons/y1-squat.js?v=0.16.0';
import y1_squat_strength from './lessons/y1-squat-strength.js?v=0.16.0';
import y1_power_squat from './lessons/y1-power-squat.js?v=0.16.0';
import y1_warrior_1 from './lessons/y1-warrior-1.js?v=0.16.0';
import y1_warrior_2 from './lessons/y1-warrior-2.js?v=0.16.0';
import basic from './basic.js?v=0.16.0';
import basic2 from './basic2.js?v=0.16.0';
import y1_mountain_course from './y1-mountain-course.js?v=0.16.0';
import y1_fold_course from './y1-fold-course.js?v=0.16.0';
import y1_twist_course from './y1-twist-course.js?v=0.16.0';
import y1_squat_course from './y1-squat-course.js?v=0.16.0';
import y1_warrior_course from './y1-warrior-course.js?v=0.16.0';

// The order here is the order on the page and in voice commands (課程一, 課程二, …).
export const COURSES = Object.freeze([basic, basic2, y1_mountain_course, y1_fold_course, y1_twist_course, y1_squat_course, y1_warrior_course]);
export const ALL_LESSONS = Object.freeze(Object.fromEntries([reach, side, open, cactus, alternate, star, y1_mountain, y1_morning_sun, y1_fold, y1_fold_flex, y1_evening, y1_deep_fold, y1_twist, y1_twist_both, y1_twist_deep, y1_squat, y1_squat_strength, y1_power_squat, y1_warrior_1, y1_warrior_2].map((l) => [l.id, l])));

for (const course of COURSES) for (const id of course.lessons)
  if (!ALL_LESSONS[id]) throw new Error(`Course ${course.id} lists an unknown lesson: ${id}`);
if (new Set(COURSES.map((c) => c.id)).size !== COURSES.length) throw new Error('Two courses share an id');
