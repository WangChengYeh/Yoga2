// 流程層・AI 下載、改、加課程包 (docs/REMOTE.md, issue 2477; ChengYeh, 2026-12-26: told what lesson is wanted, the AI writes it and puts it in, and one that is
// there it takes down, changes and brings back). The same road as the 課程包 card (pack-panel.js): checked as ever, kept on this phone alone.
import { COURSES, ALL_LESSONS, PACK_LIST, PACK_ERRORS, checkPack, courseURL } from '../coach/lesson/course.js?v=0.20.134';
import { BUILT_IN_PACKS } from '../courses/index.js?v=0.20.134';
import { keepPack, canGoBack, goBack, PACK_FORMAT, PACK_MAX_BYTES } from '../courses/pack.js?v=0.20.134';
import { trAll } from '../devices/language/index.js?v=0.20.134';
import { packText as kept } from './pack-panel.js?v=0.20.134';
import { writeCourse } from '../courses/pack-write.js?v=0.20.134';

export const PAGE = 20000 /* characters of a pack in one answer */, PART = 30000 /* …and in one question: with its quotes escaped it fits what the phone takes at once */;
/** A pack's text: the person's own first; a course written in code as a pack made of it. null: there is none. */
export const packText = id => kept(id) ?? (c => (c && !c.pack ? `${JSON.stringify(trAll(writeCourse(c, ALL_LESSONS)), null, 1)}\n` : null))(COURSES.find(c => c.id === id));
const TOLD = 'yoga2.remote.added', guide = () => BUILT_IN_PACKS[0]['說明'];
/** A small whole one to begin from: two steps up, held, and down. */
export const EXAMPLE = Object.freeze({ format: PACK_FORMAT, id: 'my-pack', name: '我的課程包', poses: { up: { arms: 166 }, squat: { knee: 60, shin: 25, forward: 2.5, arms: 90 } },
  lessons: [{ id: 'easy-squat', name: '輕鬆深蹲', description: '慢慢蹲下，再站起來。', tip: '膝蓋對著腳尖，背打直。', steps: [
    { state: 'SETUP', seconds: 4, pose: 'stand', show: '雙腳與肩同寬站好。', say: '雙腳與肩同寬。' }, { state: 'MOVEMENT', seconds: 6, pose: 'squat', show: '吐氣，屁股往後坐，慢慢蹲下。', say: '吐氣，慢慢蹲下。' },
    { state: 'HOLD', seconds: 8, pose: 'squat', show: '停在這裡，保持呼吸。', say: '停住，自然呼吸。' }, { state: 'TRANSITION', seconds: 6, pose: 'stand', show: '吸氣，站起來。', say: '吸氣，站起來。' }] }],
  courses: [{ id: 'easy', name: '輕鬆深蹲課', lessons: ['easy-squat'] }] });

/** open(course): the page is loaded again at that course, a moment later. */
export function createRemotePacks({ storage = globalThis.localStorage, session = globalThis.sessionStorage, open, lasts = () => globalThis.localStorage?.lasts !== false } = {}) {
  let parts = [];
  const builtIn = id => BUILT_IN_PACKS.some(p => p.id === id), tell = words => { try { session?.setItem(TOLD, words); } catch { /* not told: it is in the list all the same */ } };
  return {
    get(id, next = 0) {
      if (id === undefined) return { packs: PACK_LIST.map(p => ({ id: p.id, name: p.name, courses: p.courses.map((name, i) => ({ id: p.courseIds[i], name })), from: p.uploaded ? 'added' : 'built-in', can_restore: canGoBack(p.id, builtIn(p.id), storage) })), written_in_code: COURSES.filter(c => !c.pack).map(c => ({ id: c.id, name: c.name })), unreadable: PACK_ERRORS.map(e => ({ id: e.id, error: e.message })), format: guide(), limits: { bytes: PACK_MAX_BYTES, characters_each_part: PART }, example: EXAMPLE };
      const text = packText(id); if (text === null) return null; const at = Math.min(next, text.length), to = Math.min(text.length, at + PAGE);
      return { id, text: text.slice(at, to), ...(to < text.length ? { next: to } : {}), characters: text.length };
    },
    add(text, part = 1, of = 1) {
      if (part > of || part !== parts.length + 1 && part !== 1) return { ok: false, error: `要照順序送：現在等的是第 ${parts.length + 1} 份。從第 1 份重新開始也可以。` };
      if (part === 1) parts = []; parts.push(text); if (part < of) return { ok: true, text: `收到第 ${part} 份，共 ${of} 份。` };
      const all = parts.join(''); parts = []; return this.whole(all);
    },
    /** A whole pack, checked and put in. */
    whole(whole) {
      if (!lasts()) return { ok: false, error: '這支手機不讓 App 存東西，加不進去。' };
      try {
        const pack = checkPack(whole), had = PACK_LIST.some(p => p.id === pack.id); keepPack(whole, pack.id, storage);
        tell(`${had ? '課程包更新了' : '加了新的課'}：${pack.courses.join('、')}。`); open(pack.courseIds[0]);
        return { ok: true, text: `${had ? '取代了' : '加好了'}「${pack.name}」：${pack.courses.join('、')}。頁面重新載入中。`, data: { reloading: true, replaced: had, courses: pack.courseIds.map((id, i) => ({ id, name: pack.courses[i] })) } };
      } catch (error) { return { ok: false, error: `沒有加入：${error.message}` }; }
    },
    back(id) { if (!goBack(id, builtIn(id), storage)) return null; tell('課程包退回上一版了。'); open(null); return '退回上一版了。頁面重新載入中。'; },
    /** What was put in before the page was loaded again: said once, on the screen too. */
    news() { try { const words = session?.getItem(TOLD); session?.removeItem(TOLD); return words || null; } catch { return null; } },
    address: course => courseURL(globalThis.location.href, course),
  };
}
