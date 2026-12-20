// Which course a level teaches (the person, 2026-12-20: 「課程跟關卡1-on-1 mapping?」「Level 1 一個完整的，for example 基礎一」):
// one whole course each, in the order the courses are listed: 第 1 關 (the yoga hall) 基本課程一, 第 2 關 基本課程二, 第 3 關
// 訓練重點課程, then the pack's 山式, 前彎… After the last course they start again from the first. Courses that are
// added (an uploaded pack) join the list, so they get levels too.
import { COURSES } from '../coach/lesson/course.js?v=0.19.49';

export function levelCourse(number, { courses = COURSES } = {}) {
  if (!(number >= 1) || !courses.length) return null;
  return courses[(number - 1) % courses.length];
}
