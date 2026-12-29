// 流程層・關卡 (docs/MODULES.md): the door opening at a building while its level loads (the person, 2026-12-11:
// 「走路順，門口等久一點 -> 門慢慢打開，5sec（這時候就在努力算）」): DOOR_MS when the work is slow; once the
// work is done the door finishes within DOOR_FINISH_MS. The stage camera is set anew at the door (issue 847, the person:
// 「進門時就要重設相機」): from wherever the person had turned it, the way there went through the houses. It starts over
// the street in front of the door, RISE up, and comes straight down to it in CAM_MS.
import { TOWN } from '../coach/roam/level-layout.js?v=0.20.140';
import { reducedMotion } from '../devices/display/motion.js?v=0.20.140';

const DOOR_MS = 5000, DOOR_FINISH_MS = 600, CAM_MS = 900, RISE = 3;   // the leaves and how far they turn: level-gates.js
// Where the camera stands: on the far sidewalk of the street before the door (issue 1311: the walkways are narrower, a fixed
// 5.5 m put it in the house across), and OVER metres to the side.
const ACROSS = 2 * TOWN.stand, OVER = 1.6;

export function createDoor({ camera, controls, stageCamera }) {
  let opening = null;
  return {
    get opening() { return opening; },
    // → { done: Promise (the door is open), stands: Promise (the camera has come to its place before the door), workDone(): the level is ready, finish the swing }
    open(door, spot) {
      let resolve, there; const done = new Promise(r => { resolve = r; }), stands = new Promise(r => { there = r; });
      let cam = null;
      if (spot && camera && controls) {
        const fx = Math.sin(spot.heading), fz = Math.cos(spot.heading);
        const toX = spot.x + fx * ACROSS + fz * OVER, toZ = spot.z + fz * ACROSS - fx * OVER;
        const V = camera.position.constructor, y = spot.y || 0, look = new V((spot.x + spot.cx) / 2, y + 1.3, (spot.z + spot.cz) / 2);
        cam = { p0: new V(toX, y + 3.2 + RISE, toZ), t0: look, p1: new V(toX, y + 3.2, toZ), t1: look };
      }
      opening = { door, cam, start: performance.now(), workDone: null, at: 0, resolve, there };
      return { done, stands, workDone: () => { if (opening) { opening.workDone = performance.now(); opening.from = opening.at; } } };
    },
    /** She leaves while it opens: over at once. The camera is the town's again, and who waits for the door goes on (and sees she has left). */
    cancel() { const o = opening; opening = null; o?.there(); o?.resolve(); },
    // Each frame.
    step() {
      if (!opening) return;
      const now = performance.now(), o = opening;
      let p = Math.min(1, (now - o.start) / DOOR_MS);
      if (o.workDone != null) p = Math.max(p, o.from + (1 - o.from) * Math.min(1, (now - o.workDone) / DOOR_FINISH_MS));
      o.at = p; o.door.set(1 - (1 - p) * (1 - p));
      if (o.cam) {
        const c = reducedMotion() ? 1 : Math.min(1, (now - o.start) / CAM_MS), e = c * c * (3 - 2 * c);
        stageCamera.lerpPosition(o.cam.p0, o.cam.p1, e); stageCamera.lerpTarget(o.cam.t0, o.cam.t1, e); stageCamera.update();
        if (c >= 1) o.there();
      } else o.there();
      if (p >= 1) { opening = null; o.there(); o.resolve(); }
    },
  };
}
