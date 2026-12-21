// 場景鏡頭／地圖上的視角 (docs/MODULES.md, issue 584 step 7: out of play-levels.js): what the map says about its own camera: how
// far it goes, how low it comes, and what 「俯瞰街景」 is. Where the person takes it is round-eyes.js's, here as everywhere
// (the person, 2026-12-17: 「一直都是人眼爲中心移動相機水平垂直，zoom in out」). Far out it used to rise and look at the middle of the
// town while the fingers were down, and went back to her when they lifted: 8–10 m away and back (issues 900, 902).

// How far it goes is REACH's (director.js), the same rule everywhere: the open town 170 m (the whole town, even on an upright
// phone: 「Zoom out 看不到全景圖」), a level's venue 40 m, nearest her face.
import { REACH } from './director.js?v=0.19.102';
export const LEVEL_ZOOM_OUT = REACH.venue, NEAREST = REACH.nearest;
/** How far the map goes, and 「俯瞰街景」 (the person, 2026-12-19: 「I expect my phone will full screen the map」): as far as the whole
 *  town with its car's road just fits the screen, seen from above round her eyes (the middle, as always), its long side along the
 *  screen's long side: from the mat it fills it; never past what is drawn. town: { x0, x1, z0, z1 } metres (play-mode.js town);
 *  camera: its fov (degrees, upright) and aspect, as they are now; at: her eyes. */
export function townFit(town, { fov, aspect }, at = { x: (town.x0 + town.x1) / 2, z: (town.z0 + town.z1) / 2 }) {
  const t = 2 * Math.tan(fov * Math.PI / 360), tall = aspect < 1, long = 2 * Math.max(at.x - town.x0, town.x1 - at.x, 0), short = 2 * Math.max(at.z - town.z0, town.z1 - at.z, 0);
  return Math.min(REACH.town, Math.max(long / (t * (tall ? 1 : aspect)), short / (t * (tall ? aspect : 1))));
}
// How low it comes is the one rule of round-eyes.js (FLOOR: down to the ground, never under it), as in every place: the map used
// to keep it 11° over her eyes far out (issue 211), and the person wanted it lower (issue 1155: 「爲什麼相機不能在再往下，還沒到地板」).
const ABOVE = .3; // radians from straight down
const NEAR_VIEW = 32;

// Out of a building (issue 1306: 「離開building的時候，會算出角度，讓鏡頭朝北，算出zoom out，看到整個城市，容易點目的地」): the camera
// is to the south of her (+x) and looks north, the sea (east) on the right, from as high as 「俯瞰街景」; how far is worked out:
// just so far that every point given is on the screen and under the buttons along its top (NDC: across, top, bottom).
export const EXIT = Object.freeze({ az: Math.PI / 2, side: .94, top: .74, bottom: -.94 });
/** How far from her eyes (m) the camera at az, el round them shows every one of points ([x, y, z]); fov (deg), aspect: the camera's. */
export function townView(points, { fov, aspect }, eyes, { az = EXIT.az, el }) {
  const t = Math.tan(fov * Math.PI / 360), c = Math.cos(el), back = [c * Math.sin(az), Math.sin(el), c * Math.cos(az)], f = back.map(v => -v);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], r0 = Math.hypot(f[2], f[0]) || 1, right = [-f[2] / r0, 0, f[0] / r0], up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const shows = r => points.every(p => { const d = p.map((v, i) => v - (eyes[i] + back[i] * r)), z = dot(d, f); if (z <= 0) return false; const x = dot(d, right) / (z * t * aspect), y = dot(d, up) / (z * t); return Math.abs(x) <= EXIT.side && y <= EXIT.top && y >= EXIT.bottom; });
  let near = 1, far = REACH.town; if (!shows(far)) return far;
  for (let i = 0; i < 40; i++) { const mid = (near + far) / 2; if (shows(mid)) far = mid; else near = mid; }
  return far;
}

export function createMapView({ stageCamera, playMode, phase, opening = () => false }) {
  const { camera, controls } = stageCamera; let roomNear = null;
  const onMap = () => playMode.active() && phase() === 'map' && !opening();
  const fit = () => townFit(playMode.town, camera, controls.target);
  playMode.setRange?.(() => ({ far: phase() === 'map' ? fit() : stageCamera.reach }));
  // 「俯瞰街景」, only on the map: as far as it goes and nearly straight above her, on the side the camera is.
  playMode.setOverview?.(() => (phase() === 'map' ? { el: Math.PI / 2 - ABOVE, r: fit() } : null));
  return {
    /** Each frame, but not in a show. From far away the 0.1 m near plane leaves too little depth precision: the sea and the road
     *  strips flicker in bands. It moves out with the distance, back when she is close again. */
    overview() {
      roomNear ??= camera.near; const d = camera.position.distanceTo(controls.target), k = onMap() ? Math.max(0, Math.min(1, (d - NEAR_VIEW) / (fit() - NEAR_VIEW))) : 0, n = Math.max(roomNear, d * .25 * k);
      if (Math.abs(camera.near - n) > 1e-3) { stageCamera.near = n; stageCamera.project(); }
    },
    /** The street view, high behind her, at once. facing: the way she faces as she comes onto the map (play-mode.js aim).
     *  wide: out of a building, the whole town instead, every house in reach of a finger (issue 1302). */
    mapView(facing = null, { wide = false } = {}) { if (playMode.active()) playMode.aim?.(wide ? 'town' : 'street', { now: true, facing }); },
  };
}
