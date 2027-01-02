// 流程層・關卡 (docs/MODULES.md): a live show — a real-time game played in the show itself
// (數字門大作戰, shows/gates.js), beside the shows that ask (level-game.js). The show gives
// show.live.create({ lesson, seed, tour }) → a controller { view(), choose(i), drag(dx, width),
// key(dir), hurry(), backFromLesson(), phase, taught, ended, endedFor }; the show's own frame()
// advances it. This file owns where the game is: the fingers (devices/touch), the yoga lesson in
// the middle and back, the panel's redraws, and the Tour walking on when it is over.
import { onLiveInput } from '../devices/touch/index.js?v=0.21.32';

/**
 * document: the page (for the fingers); changed(): draw the bars again; lesson(): to the mat now,
 * start() follows when she is back; ended(): the Tour is at the ending and goes on. start(…, { tour, mv }): tour() says whether the Tour is on (the show itself is told once, at its start), mv: whether it is the MV mode's.
 */
export function createLiveGame({ document, changed = () => {}, lesson = () => {}, ended = () => {}, onRuntime = () => {}, storage = null, custom = null, seed = () => Math.floor(Math.random() * 1e9) }) {
  let game = null, id = null, tour = () => false, waiting = false, off = null, lastKey = '', lastDraw = 0, steers = true;
  const draw = force => {
    if (!game) return;
    const view = game.view(), key = JSON.stringify(view), now = performance.now();
    if (!force && (key === lastKey || now - lastDraw < 180)) return;
    lastKey = key; lastDraw = now; changed();
  };
  const listen = () => {
    off?.();
    off = document?.addEventListener ? onLiveInput(document, {
      drag: steers ? (dx, width) => game?.drag(dx, width) : null,
      key: dir => game?.key(dir),
    }) : null;
  };
  return {
    /** The show of this level begins: fresh, or back from the lesson it asked for. */
    start(show, levelId, { tour: walking = () => false, mv = false } = {}) {
      if (!show?.live) { this.stop(); return; }
      if (waiting && game) { waiting = false; game.backFromLesson(); listen(); draw(true); return; }
      tour = walking; id = levelId; steers = show.live.steers !== false;
      game = show.live.create({ seed: seed(), tour: tour(), mv, storage, custom, changed: () => draw(true), lesson: () => { waiting = true; off?.(); off = null; changed(); lesson(); } });
      onRuntime('game', { phase: 'live-start', code: id });
      listen(); draw(true);
    },
    stop() { game = null; waiting = false; steers = true; off?.(); off = null; lastKey = ''; },
    get on() { return Boolean(game); },
    /** True only when this live game takes finger drags to steer (e.g. gate-runner); false lets the person turn and zoom the camera freely (e.g. Nightclub / MV). */
    get steers() { return Boolean(game && steers); },
    /** The yoga lesson of this game is done: after the ending there is no second one. */
    get taught() { return Boolean(game?.taught); },
    /** For the panel: the same shape as level-game.js's view. */
    get view() { return game ? game.view() : null; },
    /** The song that plays and how far it is (the nightclub and the MV), for an AI outside and for the microphone; null: none. */
    get song() { return game?.song ?? null; }, get trackTime() { return game?.trackTime ?? 0; },
    choose(index) {
      if (!game || waiting) return false;
      const ok = game.choose(index);
      if (ok) { onRuntime('game', { phase: 'live-choice', code: `${id}:${index}` }); draw(true); }
      return ok;
    },
    heard(said) {
      if (!game?.heard || waiting) return null;
      const reply = game.heard(said);
      if (reply != null) draw(true);
      return reply;
    },
    redraw() { draw(true); },
    /** 快一點: the run goes at double speed (and back). */
    hurry() { if (!game) return false; game.hurry(); draw(true); return true; },
    again() { return false; }, // 再玩一次 goes through the flow's replay, which starts it fresh
    /** Each frame: the panel follows the run; the Tour walks on once it has ended. */
    step() {
      if (!game) return;
      draw(false);
      if (game.ended && game.endedFor > 1.2 && tour()) { tour = () => false; ended(); }
    },
  };
}
