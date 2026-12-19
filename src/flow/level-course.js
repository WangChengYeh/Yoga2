// Which course a level teaches after its show (the person, 2026-12-12: 「每個表演過後對應一個課程，
// json 第一堂是山式，第二是前彎，對應就是第二關第三關」): the course pack's courses in order, from
// 第 2 關 (第 1 關 is the yoga hall). After the pack's last course they start again from its first.
// The first pack in use is read, so an uploaded pack with other courses changes the levels too.
import { COURSES, PACK_LIST } from '../coach/lesson/course.js?v=0.18.127';

export function levelCourse(number, { courses = COURSES, packs = PACK_LIST } = {}) {
  const ids = packs[0]?.courseIds || [], list = ids.map((id) => courses.find((c) => c.id === id)).filter(Boolean);
  if (!(number >= 2) || !list.length) return null;
  return list[(number - 2) % list.length];
}
