// 流程層・關卡 (docs/MODULES.md): the door opening at a building while its level loads (the person, 2026-12-11:
// 「走路順，門口等久一點 -> 門慢慢打開，5sec（這時候就在努力算）」): DOOR_MS when the work is slow; once the
// work is done the door finishes within DOOR_FINISH_MS. The stage camera turns to the door in CAM_MS: half the
// buildings face away from the map's camera.
const DOOR_MS = 5000, DOOR_FINISH_MS = 600, CAM_MS = 900;   // the leaves and how far they turn: level-gates.js

export function createDoor({ camera, controls, stageCamera }) {
  let opening = null;
  return {
    get opening() { return opening; },
    // → { done: Promise (the door is open), workDone(): the level is ready, finish the swing }
    open(door, spot) {
      let resolve; const done = new Promise(r => { resolve = r; });
      let cam = null;
      if (spot && camera && controls) {
        const fx = Math.sin(spot.heading), fz = Math.cos(spot.heading);
        const toX = spot.x + fx * 5.5 + fz * 1.6, toZ = spot.z + fz * 5.5 - fx * 1.6;
        cam = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new camera.position.constructor(toX, 3.2, toZ), t1: new camera.position.constructor((spot.x + spot.cx) / 2, 1.3, (spot.z + spot.cz) / 2) };
      }
      opening = { door, cam, start: performance.now(), workDone: null, at: 0, resolve };
      return { done, workDone: () => { if (opening) { opening.workDone = performance.now(); opening.from = opening.at; } } };
    },
    // Each frame.
    step() {
      if (!opening) return;
      const now = performance.now(), o = opening;
      let p = Math.min(1, (now - o.start) / DOOR_MS);
      if (o.workDone != null) p = Math.max(p, o.from + (1 - o.from) * Math.min(1, (now - o.workDone) / DOOR_FINISH_MS));
      o.at = p; o.door.set(1 - (1 - p) * (1 - p));
      if (o.cam) {
        const c = Math.min(1, (now - o.start) / CAM_MS), e = c * c * (3 - 2 * c);
        stageCamera.lerpPosition(o.cam.p0, o.cam.p1, e); stageCamera.lerpTarget(o.cam.t0, o.cam.t1, e); stageCamera.update();
      }
      if (p >= 1) { opening = null; o.resolve(); }
    },
  };
}
