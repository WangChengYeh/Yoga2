// 場景鏡頭／地圖上的視角 (docs/MODULES.md, issue 584 step 7: out of play-levels.js). On the map the camera stands
// high behind her; pinched far out it rises to a view over the whole town; the limits of the person's turning
// are the map's own there and the practice room's elsewhere. One source of the scene's camera, with its own
// state (what the practice room's limits were, whether the view from above is on).
import * as THREE from 'three';
import { STREET, nearness } from './director.js?v=0.18.17';

export function createMapView({ stageCamera, playMode, phase, opening = () => false, middle }) {
  const { camera, controls } = stageCamera;
  // On the map the camera stands high behind her, looking up the avenue, so the town shows as
  // streets and blocks (it follows her as she walks, play-mode.js).
  const MAP_ZOOM_OUT = 170, LEVEL_ZOOM_OUT = 40;
  // Pinching out on the map reaches the whole town, even on an upright phone (the person, 2026-12-12:
  // 「Zoom out 看不到全景圖」): the camera's 35° field is only about 16° wide there, and the town is
  // about 49 m across with the car's road round it (issue 846), so 170 m (it was 120). Inside a level the old 40 m (beyond that is past the venue).
  // Farther than the usual map view, the camera also rises and looks down on the middle of the town,
  // so a pinch out ends in a bird's-eye view of every building, not more field in front of her.
  const TOWN_MIDDLE = middle, NEAR_VIEW = 32;
  let levelPolar = null, levelMaxPolar = null, levelNear = null, over = false;
  // The town's camera looks at a point on the ground: the practice room's lowest angle (104° from
  // straight down, fine for a target at her waist) took it under the street (issue 211, the person's
  // iPhone screenshot: houses seen from below). On the map it stays at least 11° above the ground,
  // and comes down level with her eyes only next to her (issue 713).
  const MAP_MAX_POLAR = .44 * Math.PI;
  function polarLimits(onMap) {
    const min = onMap ? Math.min(levelPolar, .1) : levelPolar, max = onMap ? Math.min(levelMaxPolar, MAP_MAX_POLAR + (Math.PI / 2 - MAP_MAX_POLAR) * nearness(camera.position.distanceTo(controls.target), 31)) : levelMaxPolar;
    if (controls.minPolarAngle !== min) stageCamera.limits.minPolarAngle = min;
    if (stageCamera.limits.maxPolarAngle !== max) stageCamera.limits.maxPolarAngle = max;
  }
  // From far away the 0.1 m near plane leaves too little depth precision: the sea and the road strips
  // flicker in bands. The near plane moves out with the distance, back when she is close again.
  const nearPlane = n => { if (Math.abs(camera.near - n) > 1e-3) { stageCamera.near = n; stageCamera.project(); } };
  function overview() {
    if (levelPolar === null) { levelPolar = controls.minPolarAngle; levelMaxPolar = stageCamera.limits.maxPolarAngle; levelNear = camera.near; }
    const onMap = phase() === 'map' && !opening();
    // The program has the camera (issue 206, play-mode.js): no bird's-eye view unless asked.
    // (The street view looks down steeper than the practice room allows: the map's lower limit.)
    polarLimits(onMap);
    if (playMode.directing?.() || !onMap) { over = false; nearPlane(levelNear); return; }
    const off = camera.position.clone().sub(controls.target), d = off.length(), k = Math.max(0, Math.min(1, (d - NEAR_VIEW) / (MAP_ZOOM_OUT - NEAR_VIEW)));
    nearPlane(Math.max(levelNear, d * .25 * k));
    // Back in from the bird's-eye view (one pinch may jump past the near end): behind her again.
    if (k <= 0 && !over) return;
    over = k > 0;
    const me = playMode.state, polar = levelPolar + (.3 - levelPolar) * k, azimuth = Math.atan2(off.x, off.z);
    stageCamera.setTarget(me.x, 0, me.z - 8).lerp(TOWN_MIDDLE, k);
    stageCamera.copyPosition(controls.target).add(new THREE.Vector3().setFromSphericalCoords(d, polar, azimuth));
    stageCamera.lookAt(controls.target);
  }
  function mapView() {
    if (!controls || !playMode.active()) return;
    const me = playMode.state;
    // High and steep: a portrait screen shows the buildings on both sides of the avenue and only
    // ground, no sky (the person: 「只要有地面」).
    stageCamera.limits.maxDistance = MAP_ZOOM_OUT;
    if (!playMode.aim?.('street', { now: true })) { stageCamera.setTarget(me.x, STREET.target[1], me.z); stageCamera.setPosition(me.x, STREET.pos[1], me.z + STREET.pos[2]); stageCamera.update(); }
  }
  // 「俯瞰街景」 (camera overview): the bird's-eye view of the whole town, only on the map. The
  // camera goes out to the farthest distance; overview() turns it into the view from above.
  playMode.setOverview?.(() => {
    if (phase() !== 'map' || !playMode.active()) return false;
    const off = camera.position.clone().sub(controls.target);
    stageCamera.copyPosition(controls.target).add(off.setLength(MAP_ZOOM_OUT)); stageCamera.update();
    return true;
  });
  return {
    overview, mapView, polarLimits, MAP_ZOOM_OUT, LEVEL_ZOOM_OUT,
    /** The practice room's own limits have been read (overview ran once): they can be put back. */
    get known() { return levelPolar !== null; },
  };
}
