// 場景鏡頭／地圖上的視角 (docs/MODULES.md, issue 584 step 7: out of play-levels.js): what the map says about its own camera: how
// far it goes, how low it comes, and what 「俯瞰街景」 is. Where the person takes it is round-eyes.js's, here as everywhere
// (the person, 2026-12-17: 「一直都是人眼爲中心移動相機水平垂直，zoom in out」). Far out it used to rise and look at the middle of the
// town while the fingers were down, and went back to her when they lifted: 8–10 m away and back (issues 900, 902).

// Pinching out on the map reaches the whole town, even on an upright phone (the person, 2026-12-12: 「Zoom out 看不到全景圖」):
// the camera's 35° field is only about 16° wide there, and the town is about 49 m across with the car's road round it
// (issue 846), so 170 m. Inside a level 40 m (beyond that is past the venue). Nearest: her face.
export const MAP_ZOOM_OUT = 170, LEVEL_ZOOM_OUT = 40, NEAREST = 1.2;
// How low it comes is the one rule of round-eyes.js (FLOOR: down to the ground, never under it), as in every place: the map used
// to keep it 11° over her eyes far out (issue 211), and the person wanted it lower (issue 1155: 「爲什麼相機不能在再往下，還沒到地板」).
const ABOVE = .3; // radians from straight down
const NEAR_VIEW = 32;

export function createMapView({ stageCamera, playMode, phase, opening = () => false }) {
  const { camera, controls } = stageCamera; let roomNear = null;
  const onMap = () => playMode.active() && phase() === 'map' && !opening();
  playMode.setRange?.(() => (phase() === 'map' ? { reach: { min: NEAREST, max: MAP_ZOOM_OUT } } : { reach: { min: NEAREST, max: LEVEL_ZOOM_OUT } }));
  // 「俯瞰街景」, only on the map: as far as it goes and nearly straight above her, on the side the camera is.
  playMode.setOverview?.(() => (phase() === 'map' ? { el: Math.PI / 2 - ABOVE, r: MAP_ZOOM_OUT } : null));
  return {
    /** Each frame, but not in a show. From far away the 0.1 m near plane leaves too little depth precision: the sea and the road
     *  strips flicker in bands. It moves out with the distance, back when she is close again. */
    overview() {
      roomNear ??= camera.near; const d = camera.position.distanceTo(controls.target), k = onMap() ? Math.max(0, Math.min(1, (d - NEAR_VIEW) / (MAP_ZOOM_OUT - NEAR_VIEW))) : 0, n = Math.max(roomNear, d * .25 * k);
      if (Math.abs(camera.near - n) > 1e-3) { stageCamera.near = n; stageCamera.project(); }
    },
    /** The street view, high behind her, at once. */
    mapView() { if (playMode.active()) playMode.aim?.('street', { now: true }); },
  };
}
