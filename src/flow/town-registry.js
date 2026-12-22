// 流程層・小鎮的名單 (docs/MODULES.md; issue 1007 建築公司): which levels, chapters, venues, shows and buildings the town has. Those
// that come with the app (src/levels/index.js, chapters.js and src/buildings/index.js, made by npm run levels) and those of the player's
// own block (flow/my-buildings.js: made for them by Claude, kept on their device), added before the town is laid out. Everything that
// asks which levels there are asks here, so a building of one's own is a level like any other.
import { LEVELS as THEIRS, VENUES as THEIR_VENUES, SHOWS as THEIR_SHOWS, WITH_FILES } from '../levels/index.js?v=0.19.141';
import { CHAPTERS as THEIR_CHAPTERS } from '../levels/chapters.js?v=0.19.141';
import { BUILDINGS as THEIR_BUILDINGS } from '../buildings/index.js?v=0.19.141';
import { GATES_PER_MAP, TOWN } from '../coach/roam/level-layout.js?v=0.19.141';

/** The player's own block: one map of its own (the person, 2026-12-18: 「每個人一個block,16個building」). */
// It stands west of the town on the same map (issue 1070: 「要在左邊再建一個16 building 的block」): a chapter with a block of its own.
export const MINE = Object.freeze({ id: 'mine', name: '我的街區', most: GATES_PER_MAP, block: TOWN.left });
export const LEVELS = [...THEIRS], CHAPTERS = [...THEIR_CHAPTERS], VENUES = { ...THEIR_VENUES }, SHOWS = { ...THEIR_SHOWS }, BUILDINGS = { ...THEIR_BUILDINGS };
export { WITH_FILES };
const ID = /^own-[0-9a-f]{8}$/;
/**
 * One building of the player's own, its four modules' defaults: level { id, name, venue, show? }, building(paint), venue { build }, show (or
 * null). Its id and its venue's are own-<8 hex>, so nothing of the app's is ever replaced. → true: it is in the town now.
 */
export function addOwn({ level, building, venue, show = null, lot = null /* its lot in the block, kept for good (my-buildings.js) */ }) {
  if (!ID.test(level?.id || '') || level.venue !== level.id || (level.show && level.show !== level.id) || typeof building !== 'function' || typeof venue?.build !== 'function') return false;
  if (LEVELS.some(l => l.id === level.id)) return false;
  let mine = CHAPTERS.find(c => c.id === MINE.id);
  if (mine && mine.levels.length >= MINE.most) return false;
  if (!mine) { mine = { id: MINE.id, name: MINE.name, block: MINE.block, levels: [] }; CHAPTERS.push(mine); }
  LEVELS.push(Object.freeze({ id: level.id, name: String(level.name || '我的房子').slice(0, 20), venue: level.id, show: level.show && show ? level.id : null, own: true, ...(Number.isInteger(lot) && lot >= 0 && lot < MINE.most ? { lot } : {}) }));
  mine.levels.push(level.id); VENUES[level.id] = async () => ({ default: venue }); BUILDINGS[level.id] = building;
  if (level.show && show) SHOWS[level.id] = async () => ({ default: show });
  return true;
}
/** How many of the player's own are in the town. */
export const ownCount = () => CHAPTERS.find(c => c.id === MINE.id)?.levels.length || 0;
