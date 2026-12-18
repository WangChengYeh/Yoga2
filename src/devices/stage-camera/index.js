// 場景鏡頭 (docs/MODULES.md, issue 584): the camera in the 3D scene that looks at the coach. Whoever wants it
// somewhere (the lesson's framing, the map's director, a show's shots, the person's fingers) asks here; nothing
// else in src/ writes the camera's place, its lens, the point it looks at, or the limits of the person's turning.
//   director.js   where the camera stands when the person is not moving it (the map, close shots)
//   framing.js    the lesson's automatic framing of her whole body
//   adjust.js     the person's turn, tilt and zoom, kept once (stageCamera.person)
//   round-eyes.js how it is laid over every source's shot: round her eyes, the one rule (lay() below)
// Reading (position, target, distances, projecting a point) is free: `camera` and `controls` are given for that.
export * from './director.js?v=0.18.108';
import { roundEyes, seen } from './round-eyes.js?v=0.18.108';
import { cameraZoom } from './camera-settings.js?v=0.18.108';
import { createPersonAdjust, REACH_TIMES } from './adjust.js?v=0.18.108';
export { roundEyes, changeTo, seen, FLOOR } from './round-eyes.js?v=0.18.108';
export { REACH_TIMES, createPersonAdjust } from './adjust.js?v=0.18.108';
export { createAutoFraming, createAvatarEnvelope, safeStageInsets, steadyInsets, observeStageInsets, INSET_HOLD_MS } from './framing.js?v=0.18.108';

/** What the camera looks at: the point the kittens, the door and the checks read. The fingers are devices/touch's; nothing here listens. */
export function createAim(camera) { const target = camera.position.clone().set(0, 0, 0); return { target, enabled: true, update() { camera.lookAt(target); } }; }

export function createStageCamera({ camera, controls = null }) {
  // Whom the camera follows now: 'lesson' (the practice view and its framing), 'map' (the town's director, a door)
  // 'show' (a show's shots, the glide to the mat) or 'kitten' (a close look at one, coach/roam/kitten-look.js). One function says it (app.js gives it; before that, anyone).
  let who = null, lent = null; const refused = {};
  let under = 0;
  const base = {
    camera, controls,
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
     * The lens is not held back: a source puts back its own when it leaves.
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
    /**
     * A source's own shot ({ pos, target }) with the person's change on it, the same way for every source (round-eyes.js): where
     * the camera stands now. eyes: hers, [x, y, z]. What a place says about itself: reach ({ min, max }: how near and how far,
     * in metres from her eyes), lowest (round-eyes.js), setting (the distance chosen in the settings), wall(eyes, pos, { own, r,
     * changed }): how far from her eyes the camera may stand that way. cut: how much of the way it stands when a wall is nearer;
     * whole: where it would stand without the wall.
     */
    laid(shot, eyes, { reach = null, lowest, setting = cameraZoom(), wall = null } = {}) {
      const own = seen(shot, eyes).r, change = this.person.value, times = reach ? { min: Math.min(reach.min / own / setting, 1), max: Math.max(reach.max / own / setting, 1) } : REACH_TIMES;
      change.zoom = setting * Math.max(times.min, Math.min(times.max, change.zoom));
      const out = roundEyes(shot, eyes, change, { fov: camera.fov, lowest }); this.person.showed(out.upDeg, times); out.cut = 1;
      const far = wall ? wall(eyes, out.pos, { own, r: out.r, changed: !this.person.none }) : Infinity;
      if (far < out.r) { out.cut = far / out.r; out.whole = { pos: [...out.pos], target: [...out.target] }; const back = out.pos.map((v, i) => (eyes[i] - v) * (1 - out.cut)); for (const at of [out.pos, out.target]) back.forEach((v, i) => { at[i] += v; }); out.r = far; }
      return out;
    },
    /** Puts the camera there. */
    stand({ pos, target }) { this.setTarget(...target); this.setPosition(...pos); this.lookAt(controls.target); },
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
    /** The picture is moved across and up by so many pixels, for the bars over it (the lesson); nothing: not moved. */
    shift(x = 0, y = 0, { width, height } = {}) { if (under) return; if (x || y) camera.setViewOffset(width, height, x, y, width, height); else if (camera.view?.enabled) { camera.clearViewOffset(); camera.updateProjectionMatrix(); } },
    /** A bar covers the picture's lowest px: the shot is framed in what is above it, and the place goes on behind the bar. 0: the whole picture. */
    underBar(px, { width, height } = {}) {
      if (!(width > 0 && height > px)) return; if (!px) { if (under) { under = 0; camera.clearViewOffset(); camera.aspect = width / height; camera.updateProjectionMatrix(); } return; }
      const key = `${px}:${width}:${height}`; if (under === key && camera.view?.enabled && camera.view.fullHeight === height - px) return; under = key;
      camera.setViewOffset(width, height - px, 0, 0, width, height);
    },
    /** It looks at its point (once a frame, and after a jump). */
    update() { controls?.update(); },
    /** May the person turn and zoom it? Decided in one place (app.js, issue 579). */
    get personCanMove() { return Boolean(controls?.enabled); },
    set personCanMove(on) { if (controls && controls.enabled !== Boolean(on)) controls.enabled = Boolean(on); },
  };
  return base;
}
