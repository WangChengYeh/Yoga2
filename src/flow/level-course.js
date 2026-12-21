// Which course a level teaches (the person, 2026-12-20: 「課程跟關卡1-on-1 mapping?」「Level 1 一個完整的，for example 基礎一」):
// one whole course each, in the order the courses are listed, to the levels that teach one (the yoga hall and the
// show levels, the Tour's levels; a wardrobe, the building company or the pet shop teach none, 「new Tour list」):
// 瑜伽館 基本課程一, 看房 基本課程二, 沙灘排球 訓練重點課程, then the pack's 山式, 前彎… After the last course they start
// again from the first. Courses that are added (an uploaded pack) join the list, so they get levels too.
import { COURSES } from '../coach/lesson/course.js?v=0.19.100';
import { LEVELS } from '../levels/index.js?v=0.19.100';
import { CHAPTERS } from '../levels/chapters.js?v=0.19.100';
import { levelOrder, isLesson } from '../coach/roam/level-layout.js?v=0.19.100';

/** Every course, in their order (Yoga, tour.js). */
export const allCourses = () => COURSES;
/** The levels that teach a course, in the map's order. */
export const teaching = (order = levelOrder(LEVELS, CHAPTERS)) => order.filter(level => level.kind === 'hall' || isLesson(level));
/** The course the level `id` teaches; null: it teaches none. */
export function levelCourse(id, { courses = COURSES, order } = {}) {
  const at = teaching(order).findIndex(level => level.id === id);
  return at < 0 || !courses.length ? null : courses[at % courses.length];
}
