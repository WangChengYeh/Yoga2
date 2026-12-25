// 1.7: a live show's camera may be her own eyes (camera.eyes: true; pos is for an app before 1.7, look is the way she looks).
// A live show: show.live.create({ seed, tour, lesson, storage }) gives a controller the app drives (view, choose, drag, key, hurry,
// backFromLesson; phase, taught, ended, endedFor); build({ rig }) gives frame(second, aspect) → { camera, caption, banner, venue }.
// key(dir): -1 left, 1 right, 0 straight on (↑). storage: kept on the device between visits (getItem, setItem), or null.
import { POSES } from '../show-kit/poses.js?v=0.18.69';

let current = null;
function createGame({ seed = 1, tour = false, lesson = () => {}, storage = null } = {}) {
  let x = 0, picks = 0; const best = Number(storage?.getItem('api-example.best') || 0);
  const game = {
    phase: 'ready', taught: false, ended: false, endedFor: null,
    view() { return game.phase === 'ended' ? { acting: false, ended: true, meters: [], badges: [] } : { acting: false, ended: false, step: picks, steps: 3, meters: [{ id: 'x', name: '位置', value: x, max: 3, min: -3 }], badges: [], ask: `走哪邊？最好 ${best}`, options: [{ index: 0, text: '左' }, { index: 1, text: '直走' }, { index: 2, text: '右' }, { index: 3, text: '先做瑜伽', lesson: true }] }; },
    choose(i) { if (i === 3) { game.phase = 'lesson'; lesson(); return true; } game.key([-1, 0, 1][i]); return true; },
    drag(dx, width) { x = Math.max(-3, Math.min(3, x + dx / Math.max(1, width) * 6)); },
    key(dir) { x += dir; picks++; game.phase = 'play'; if (picks >= 3) { game.phase = 'ended'; game.ended = true; game.endedFor = tour ? 'tour' : 'done'; storage?.setItem('api-example.best', String(Math.max(best, picks))); } },
    hurry() { game.key(0); },
    backFromLesson() { game.taught = true; game.phase = 'play'; },
    seed,
  };
  return game;
}
export const exampleLive = { create(options) { current = createGame(options); return current; } };
export default {
  id: 'api-example', venue: 'api-example', name: '介面範例', interactive: true, live: exampleLive,
  seconds: 30, assets: Object.freeze({}), music: false, says: Object.freeze([]),
  async build({ rig }) {
    const Q = rig.compile(POSES);
    return {
      live: true,
      frame(second, aspect) {
        const game = current || exampleLive.create({});
        rig.stand(Q, 'stand', 'stand', 0, 0, 0, 0);
        return { camera: game.phase === 'play' ? { eyes: true, pos: [0, 1.6, aspect < 1 ? 6 : 5], look: [game.view().meters[0].value, 1.2, -10], fov: 60 } : { pos: [0, 1.6, aspect < 1 ? 6 : 5], look: [0, 1, 0] }, caption: game.phase === 'ended' ? '到了' : '走哪邊？', banner: '介面範例', venue: { t: second, has: () => false, meter: () => 0, mood: 'calm', part: 0 } };
      },
      dispose() {},
    };
  },
};
