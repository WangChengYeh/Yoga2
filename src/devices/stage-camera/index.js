// 場景鏡頭 (docs/MODULES.md, issue 584): the camera in the 3D scene that looks at the coach. Whoever wants it
// somewhere (the lesson's framing, the map's director, a show's shots, the person's fingers) asks here; nothing
// else in src/ writes the camera's place, its lens, the point it looks at, or the limits of the person's turning.
//   director.js   where the camera stands when the person is not moving it (the map, close shots)
//   framing.js    the lesson's automatic framing of her whole body
//   adjust.js     the person's turn, tilt and zoom, kept once and laid over every source's shot (stageCamera.person)
// Reading (position, target, distances, projecting a point) is free: `camera` and `controls` are given for that.
export * from './director.js?v=0.18.18';
import { createPersonAdjust } from './adjust.js?v=0.18.18';
export { SHOW_ADJUST, createPersonAdjust } from './adjust.js?v=0.18.18';
export { createAutoFraming, createAvatarEnvelope, safeStageInsets, steadyInsets, observeStageInsets, INSET_HOLD_MS } from './framing.js?v=0.18.18';

const LIMITS = ['minDistance', 'maxDistance', 'minPolarAngle', 'maxPolarAngle', 'minAzimuthAngle', 'maxAzimuthAngle', 'enableZoom', 'enablePan', 'enableRotate'];

/** Nobody looks from under the floor: the lowest the camera may stand, in metres. The angle that is, depends on how far it stands
 *  and how high the point it looks at is: the yoga room's fixed 104° was made for 3 m, and from 9 m (issue 457's long lens) it went under the mat. */
export const FLOOR = .12;
export const floorAngle = (targetY, distance) => Math.acos(Math.max(-1, Math.min(1, (FLOOR - targetY) / Math.max(distance, 1e-6))));

export function createStageCamera({ camera, controls = null }) {
  // Whom the camera follows now: 'lesson' (the practice view and its framing), 'map' (the town's director, a door)
  // 'show' (a show's shots, the glide to the mat) or 'kitten' (a close look at one, coach/roam/kitten-look.js). One function says it (app.js gives it; before that, anyone).
  let who = null, lent = null; const refused = {};
  // What the person's fingers may do, and how far: every source sets its own and nobody restores another's.
  // limits.maxPolarAngle: as low as the source allows; controls.maxPolarAngle: that, or the floor if it comes first (a show flies where it wants).
  const limits = {}; let lowest = null;
  const aboveFloor = () => { if (controls && lowest === null) lowest = controls.maxPolarAngle; if (!controls?.target || !(lowest > 0)) return; controls.maxPolarAngle = who?.() === 'show' ? lowest : Math.min(lowest, floorAngle(controls.target.y, camera.position.distanceTo(controls.target))); };
  for (const key of LIMITS) Object.defineProperty(limits, key, { enumerable: true, get: () => (key === 'maxPolarAngle' ? lowest ?? controls?.[key] : controls?.[key]), set: value => { if (!controls) return; if (key === 'maxPolarAngle') { lowest = value; aboveFloor(); } else controls[key] = value; } });
  let under = 0;
  Object.preventExtensions(limits); // a key that is not a limit is a mistake
  const base = {
    camera, controls, limits,
    /** What the person changed, added on the program's shot; a new scene resets it (adjust.js, issue 710). */
    person: createPersonAdjust(),
    /** follow(() => 'lesson' | 'map' | 'show' | 'kitten'): the one place that says whom the camera follows. */
    follow(resolve) { who = resolve; },
    get source() { return who ? who() : null; },
    /** A close look borrows the camera from the place it is in and says how it gives it back; null: given back. A place that is
     *  left, or begins something of its own, takes it back first, so that nobody starts from a borrowed view (a kitten's face
     *  was taken for the yoga room's distance, and the town was all paving stones). */
    lend(giveBack) { lent = giveBack; },
    takeBack() { const back = lent; lent = null; back?.(); },
    /** Writes that were not let through, by source (the debug bundle: who tried while it was not theirs). */
    get refused() { return { ...refused }; },
    /**
     * The camera as one source sees it: the same interface, but where it stands and what it looks at can be
     * written only while the camera follows that source. Another source's write does nothing (and is counted).
     * The lens and the limits are not held back: a source puts back its own when it leaves.
     */
    as(name) {
      const mine = () => { if (!who || who() === name) return true; refused[name] = (refused[name] || 0) + 1; return false; };
      const spare = () => camera.position.clone(); // a write refused still returns a vector to chain on
      return Object.create(base, {
        setPosition: { value: (x, y, z) => (mine() ? base.setPosition(x, y, z) : spare().set(x, y, z)) },
        copyPosition: { value: v => (mine() ? base.copyPosition(v) : spare().copy(v)) },
        lerpPosition: { value: (a, b, t) => (mine() ? base.lerpPosition(a, b, t) : spare().lerpVectors(a, b, t)) },
        addPosition: { value: v => (mine() ? base.addPosition(v) : spare().add(v)) },
        setTarget: { value: (x, y, z) => (mine() ? base.setTarget(x, y, z) : spare().set(x, y, z)) },
        copyTarget: { value: v => (mine() ? base.copyTarget(v) : spare().copy(v)) },
        lerpTarget: { value: (a, b, t) => (mine() ? base.lerpTarget(a, b, t) : spare().lerpVectors(a, b, t)) },
        addTarget: { value: v => (mine() ? base.addTarget(v) : spare().add(v)) },
        lookAt: { value: (...at) => { if (mine()) base.lookAt(...at); } },
        mine: { get: () => !who || who() === name },
      });
    },
    get position() { return camera.position; },
    get target() { return controls?.target || null; },
    // Where it stands. Each returns the live vector, as three.js does.
    setPosition(x, y, z) { return camera.position.set(x, y, z); },
    copyPosition(v) { return camera.position.copy(v); },
    lerpPosition(a, b, t) { return camera.position.lerpVectors(a, b, t); },
    addPosition(v) { return camera.position.add(v); },
    // The point it looks at (the person's turning goes around this point).
    setTarget(x, y, z) { return controls.target.set(x, y, z); },
    copyTarget(v) { return controls.target.copy(v); },
    lerpTarget(a, b, t) { return controls.target.lerpVectors(a, b, t); },
    addTarget(v) { return controls.target.add(v); },
    lookAt(...at) { camera.lookAt(...at); },
    // The lens. project() after changing any of them.
    get fov() { return camera.fov; }, set fov(value) { camera.fov = value; },
    /** How many times nearer the lens shows it, over whatever lens a place has set (1: as it is). */
    get magnify() { return camera.zoom; }, set magnify(value) { camera.zoom = value; },
    get near() { return camera.near; }, set near(value) { camera.near = value; },
    get far() { return camera.far; }, set far(value) { camera.far = value; },
    get aspect() { return camera.aspect; }, set aspect(value) { camera.aspect = value; },
    project() { camera.updateProjectionMatrix(); },
    /** A bar covers the picture's lowest px: the shot is framed in what is above it, and the place goes on behind the bar. 0: the whole picture. */
    underBar(px, { width, height } = {}) {
      if (!(width > 0 && height > px)) return; if (!px) { if (under) { under = 0; camera.clearViewOffset(); camera.aspect = width / height; camera.updateProjectionMatrix(); } return; }
      const key = `${px}:${width}:${height}`; if (under === key && camera.view?.enabled && camera.view.fullHeight === height - px) return; under = key;
      camera.setViewOffset(width, height - px, 0, 0, width, height);
    },
    /** The person's turning and the damping take effect (once a frame, and after a jump). */
    update() { aboveFloor(); controls?.update(); },
    /** May the person turn and zoom it? Decided in one place (app.js, issue 579). */
    get personCanMove() { return Boolean(controls?.enabled); },
    set personCanMove(on) { if (controls && controls.enabled !== Boolean(on)) controls.enabled = Boolean(on); },
  };
  return base;
}
