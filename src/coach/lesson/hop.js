// 上課中跳到別的時間，她的身體 (docs/MODULES.md): 「下一個」, 「再一次」 or a movement tapped in the list, and her raised hands were at her sides in one frame,
// or she stood where she had lain. On her feet her joints go over by themselves, as out of a show (coach/show/arrive.js); to or from the mat the last
// picture fades over the new one (flow/dissolve.js), for no short way leads there.
import { createArrival, BODY_MS } from '../show/arrive.js?v=0.20.110';

const STILL = 500 /* ms: longer ago she was somewhere else (a show, the town) */, DRAG = 300 /* ms: the slider held and drawn is no jump at each step */, STEP = 1 /* s */;

/** model(): her now; dissolve: { hold(), fade() }. */
export function createHop({ model, dissolve = null, arrival = createArrival }) {
  let seen = null, way = null, from = 0, jumped = -Infinity;
  return {
    /** Before she is posed for time (s) of the lesson; floor: this movement is down on the mat; drawn: frames come one after the other (not under the open menu). */
    before({ time, now, floor = false, drawn = true }) {
      way?.off(); const last = seen; seen = { time, now, floor, who: model() };
      if (!last || last.who !== seen.who || now - last.now > STILL) { way = null; return; }
      if (time >= last.time - 1e-6 && time <= last.time + STEP) return;
      const held = now - jumped < DRAG; jumped = now; if (!drawn || held || way) return;
      if (floor || last.floor) { if (dissolve?.hold()) dissolve.fade(); return; }
      way = arrival(seen.who, 0); from = now;
    },
    /** After: her body on its way from where it was. */
    after(now) { if (!way) return; const k = Math.min(1, (now - from) / BODY_MS); if (k >= 1) way = null; else way.lay(k * k * (3 - 2 * k), 0); },
  };
}
