// 場景鏡頭 (docs/MODULES.md, issue 584): the camera in the 3D scene that looks at the coach. Whoever wants it
// somewhere (the lesson's framing, the map's director, a show's shots, the person's fingers) asks here; nothing
// else in src/ writes the camera's place, its lens, the point it looks at, or the limits of the person's turning.
//   director.js   where the camera stands when the person is not moving it (the map, close shots)
//   framing.js    the lesson's automatic framing of her whole body
//   adjust.js     the person's turn, tilt and zoom, kept once (stageCamera.person)
//   round-eyes.js how it is laid over every source's shot: round her eyes, the one rule (lay() below)
// Reading (position, target, distances, projecting a point) is free: `camera` and `controls` are given for that.
export * from './director.js?v=0.21.33';
import { roundEyes, seen, fromEyes } from './round-eyes.js?v=0.21.33';
import { PLAY_FOV, REACH } from './director.js?v=0.21.33';
import { cameraZoom } from './camera-settings.js?v=0.21.33';
import { createHeldShot, farFor, faceHigh, WHOLE, FAR } from './held-shot.js?v=0.21.33';
import { createPersonAdjust, REACH_TIMES } from './adjust.js?v=0.21.33';
export { roundEyes, changeTo, seen, FLOOR } from './round-eyes.js?v=0.21.33';
export { REACH_TIMES, createPersonAdjust } from './adjust.js?v=0.21.33';
export { createAutoFraming, createAvatarEnvelope, safeStageInsets, steadyInsets, observeStageInsets, INSET_HOLD_MS, LEAD } from './framing.js?v=0.21.33';

// A wall nearer than the shot wants: the lens widens, as far as a field this wide (degrees, up and down; the lesson's 12° lens
// widened to 0.22 of itself, framing.js had it), whatever the lens is: the town's 35° widens less.
const WIDEST_FOV = 51, half = fov => Math.tan(fov * Math.PI / 360);
const widest = fov => Math.min(1, half(fov) / half(WIDEST_FOV));

/** What the camera looks at: the point the kittens, the door and the checks read. The fingers are devices/touch's; nothing here listens. */
export function createAim(camera) { const target = camera.position.clone().set(0, 0, 0); return { target, enabled: true, update() { camera.lookAt(target); } }; }

export function createStageCamera({ camera, controls = null }) {
  // Whom the camera follows now: 'lesson' (the practice view and its framing), 'map' (the town's director, a door)
  // 'show' (a show's shots, the glide to the mat) or 'kitten' (a close look at one, coach/roam/kitten-look.js). One function says it (app.js gives it; before that, anyone).
  let who = null, lent = null, sceneName, cutTo = {}; const refused = {};
  let whom = () => null, under = 0, walls = null, ground = () => 0, reach = REACH.venue, goes = REACH.venue /* how far the shot laid last may go: the open town farther than a venue */, overlooks = () => null; // what the place she is in says (walls below)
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
     * The place she is in says what stops the camera, and nothing else does (the person, 2026-12-19: 「統一成一套規則」):
     * walls(at, toward, { from, most }): how many metres from at (her eyes) the camera may stand toward `toward` before
     * something would hide her (coach/show/way-back.js; the town's and each venue's), Infinity: nothing; ground(x, z): how high
     * the ground is there. A venue puts its own while she is in it and gives the town's back (flow/place-behind.js).
     */
    get walls() { return walls; }, set walls(f) { walls = f || null; },
    get ground() { return ground; }, set ground(f) { ground = f || (() => 0); },
    /** How far the place she is in is drawn, metres from her (REACH.venue; the tower, with the whole town under her: REACH.town, issue 1299):
     *  the farthest the person may take the camera there. */
    get reach() { return reach; }, set reach(m) { reach = m || REACH.venue; },
    /** What the place she is in lets her overlook, far under her (the town under the tower, flow/overlook.js view): () => [x, y, z] or null. */
    get overlooks() { return overlooks; }, set overlooks(f) { overlooks = f || (() => null); },
    /**
     * A source's own shot ({ pos, target, placed? }) with the person's change on it, the same way for every source and every
     * place (round-eyes.js): where the camera stands now. eyes: hers, [x, y, z]. far: how far this place goes, metres it stands
     * (REACH.venue or REACH.town); nearest: where it would touch her face (REACH.nearest from her eyes). setting: the distance chosen in the settings; origin: where the shot's numbers start ([0, 0, 0]: the world;
     * the map's shots are from her feet). A wall stops it: from 0.6 m before her eyes, or, for a shot its maker placed
     * (placed: a show's camera) that the person has not turned, from that shot (it is where its maker put it). cut: how much
     * of the way it stands when a wall is nearer; whole: where it would stand without the wall.
     */
    /**
     * The one rule of when the person's turn and zoom go back to zero (the person, 2026-12-19: 「換場景就歸零」): the name of
     * the scene shown (app.js sceneNow(), asked each frame) is not the one before. A double tap is the person's own (camera-gestures.js).
     */
    scene(name) { if (name === sceneName) return false; const first = sceneName === undefined; sceneName = name; if (!first) this.person.reset(); return !first; },
    /** The same rule for a show whose camera cuts from shot to shot (the nightclub; any other names none): what the person turned goes with the shot they turned it in, all they changed with the song.
     *  Never from under their fingers: then it goes at the next cut. */
    cut(shot, song) {
      if (shot === cutTo.shot) return; const from = cutTo, held = this.person.touching; cutTo = { shot, song: held && from.shot !== undefined ? from.song : song };
      if (from.shot === undefined || shot === undefined || held) return; if (from.song !== song) this.person.reset(); else this.person.endTurn();
    },
    /** The person's change laid over a shot from her own eyes (round-eyes.js fromEyes): { pos, target, lens: times the shot's own
     *  lens (their zoom out is a wider one, in is a narrower one, as far as `times` allows) }. */
    fromEyes(shot, { times = REACH_TIMES } = {}) {
      const change = this.person.value, out = fromEyes(shot, change); this.person.showed(out.upDeg, times);
      return { ...out, lens: 1 / Math.max(times.min, Math.min(times.max, change.zoom)) };
    },
    laid(shot, eyes, { far = reach, setting = cameraZoom(), origin = null, round = null } = {}) {
      goes = far;
      const at = origin || [0, 0, 0]; let near = 1;
      // Asked for (hold): that shot instead, at her eyes as they are, through no wider a lens than the town's: a show's 80° so near drew her face like a spoon.
      if (this.person.held) { const e = whom()?.eyes; if (e) eyes = [e.x - at[0], e.y - at[1], e.z - at[2]]; const fov = Math.min(camera.fov, PLAY_FOV); near = half(camera.fov) / half(fov); shot = this.person.held.shot(eyes, fov); setting = 1; }
      const world = v => v.map((n, i) => n + at[i]), { r: own, az } = seen(shot, eyes), change = this.person.value;
      // round: radians from the place's front (+z): the shot's own turn and the person's together go no farther (the nightclub: past her side the DJ's booth stands before her).
      if (round != null && change.turnDeg && !this.person.held) { const deg = 180 / Math.PI, most = Math.max(round, Math.abs(az)), turn = (Math.max(-most, Math.min(most, az + change.turnDeg / deg)) - az) * deg; if (Math.abs(turn - change.turnDeg) > 1e-6) { change.turnDeg = turn; this.person.stopsAt(turn); } }
      const times = { min: Math.min(REACH.nearest / own / setting, 1), max: Math.max(far / own / setting, 1) };
      change.zoom = setting * Math.max(times.min, Math.min(times.max, change.zoom));
      const below = overlooks(), out = roundEyes(shot, eyes, change, { fov: camera.fov, ground: (x, z) => ground(x + at[0], z + at[2]) - at[1], over: below && below.map((v, i) => v - at[i]) }); out.cut = 1; out.near = near;
      const turned = Boolean(change.turnDeg || change.upDeg), from = shot.placed && !turned ? own : .6;
      const way = walls && out.r > from ? walls(world(eyes), world(out.pos), { from, most: out.r }) : Infinity;
      // Past where the widest lens still shows more, pinching out does nothing: the person's value stops there, so that pinching in answers at once.
      if (way < out.r) times.max = Math.max(times.min, Math.min(times.max, way / widest(camera.fov) / own / setting));
      this.person.showed(out.upDeg, times);
      if (way < out.r) { out.cut = Math.max(way, Math.min(from, out.r)) / out.r; out.whole = { pos: [...out.pos], target: [...out.target] }; out.eyes = [...eyes]; const back = out.pos.map((v, i) => (eyes[i] - v) * (1 - out.cut)); for (const p of [out.pos, out.target]) back.forEach((v, i) => { p[i] += v; }); out.r *= out.cut; }
      return out;
    },
    /** Whom it looks at: () => { eyes: { x, y, z }, heading } (app.js), or null. */
    set subject(f) { whom = f; },
    /** Where the camera is round her, in numbers: { turn: degrees from her front, up: degrees over her eyes, distance: m from them, lens: degrees, held: asked for (hold) or not }. */
    get round() {
      const at = whom(); if (!at) return null; const [x, y, z] = ['x', 'y', 'z'].map(k => camera.position[k] - at.eyes[k]), r = Math.hypot(x, y, z), deg = a => Math.round(a * 180 / Math.PI);
      const turn = Math.atan2(x, z) - at.heading; return { turn: deg(Math.atan2(Math.sin(turn), Math.cos(turn))) + 0, up: deg(Math.asin(y / (r || 1))) + 0, distance: +r.toFixed(2), lens: Math.round(2 * Math.atan(half(camera.fov) / (camera.zoom || 1)) * 180 / Math.PI), held: Boolean(this.person.held) };
    },
    /**
     * It stands where it is told and stays on her (held-shot.js), over the lesson's, the show's or the town's own shot: { turn, up, distance } (what is not said stays as it is)
     * or a name: 'closeup', 'whole', 'front', 'left', 'right', 'back'; closer: how many times nearer. false: she is not there yet. person.reset(): the program's own again.
     */
    hold({ name = null, closer = 1, turnBy = 0, upBy = 0, ...asked } = {}, { still = false } = {}) {
      const at = this.round; if (!at) return false;
      const fov = Math.min(camera.fov, PLAY_FOV), own = this.person.held?.goal, was = own && this.person.value.zoom === 1 && !this.person.value.turnDeg && !this.person.value.upDeg ? own : at, side = { closeup: 0, front: 0, left: 90, back: 180, right: -90 }[name];
      const goal = { turn: was.turn + turnBy, up: was.up + upBy, distance: was.distance / closer };
      if (side !== undefined) { goal.turn = side; if (goal.distance > FAR) goal.distance = farFor(WHOLE, fov); goal.up = Math.max(-10, Math.min(25, goal.up)); }
      if (name === 'closeup') { goal.up = 0; goal.distance = farFor(faceHigh(camera.aspect), fov); } if (name === 'whole') { goal.up = Math.max(0, Math.min(10, goal.up)); goal.distance = farFor(WHOLE, fov); }
      for (const [k, v] of Object.entries(asked)) if (Number.isFinite(v)) goal[k] = v;
      goal.turn = ((goal.turn + 180) % 360 + 360) % 360 - 180; goal.up = Math.max(-80, Math.min(89, goal.up)); goal.distance = Math.max(REACH.nearest, Math.min(Math.max(reach, goes, closer < 1 ? was.distance : 0), goal.distance)); // farther is never nearer: how far the town goes changes with what is looked at, and from its farthest she came nearer each time
      if (was === own) this.person.held.change(goal, fov);
      else this.person.hold(createHeldShot({ heading: () => whom()?.heading ?? 0, from: { az: at.turn * Math.PI / 180 + whom().heading, el: at.up * Math.PI / 180, r: at.distance }, goal, fov, still }));
      return true;
    },
    /** What was asked for is let go: the place's own shot again. */
    release() { this.person.reset(); },
    /** Puts the camera there. Stopped by a wall (cut < 1), the lens is wider by as much and the camera has come forward along the
     *  way it looks, so that she is as large and where she was in the picture (framing.js had it for the lesson; now everywhere). */
    stand(out) {
      const cut = out.cut < 1 && out.whole ? out.cut : 1, k = Math.max(widest(camera.fov), cut) * (out.near || 1);
      if (Math.abs((camera.zoom ?? 1) - k) > 1e-3) { camera.zoom = k; camera.updateProjectionMatrix(); }
      let { pos, target } = out;
      if (cut < 1 && out.eyes) { const w = out.whole, ahead = w.target.map((v, i) => v - w.pos[i]), long = Math.hypot(...ahead) || 1, way = ahead.map(v => v / long), step = way.reduce((sum, v, i) => sum + v * (out.eyes[i] - w.pos[i]), 0) * (1 - cut); pos = w.pos.map((n, i) => n + way[i] * step); target = w.target.map((n, i) => n + way[i] * step); }
      this.setTarget(...target); this.setPosition(...pos); this.lookAt(controls.target);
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
    /** The picture is moved across and up by so many pixels, for the bars over it (the lesson), and drawn smaller about its middle (scale) where they leave too little; nothing: not moved. */
    shift(x = 0, y = 0, { width, height, scale = 1 } = {}) { if (under) return; if (x || y || scale !== 1) camera.setViewOffset(width * scale, height * scale, x - width * (1 - scale) / 2, y - height * (1 - scale) / 2, width, height); else if (camera.view?.enabled) { camera.clearViewOffset(); camera.updateProjectionMatrix(); } },
    /** A bar covers the picture's lowest px, a card the rightmost (right): the shot is framed in what is left, and the place goes on behind them. 0: the whole picture. */
    underBar(px, { width, height, right = 0 } = {}) {
      if (!(width > right && height > px)) return; if (!px && !right) { if (under) { under = 0; camera.clearViewOffset(); camera.aspect = width / height; camera.updateProjectionMatrix(); } return; }
      const key = `${px}:${right}:${width}:${height}`; if (under === key && camera.view?.enabled && camera.view.fullHeight === height - px && camera.aspect === (width - right) / (height - px) /* a resize of the page (省電模式, 重設視角, the 3D given back) puts the whole canvas's: she was a fifth too wide to the show's end */) return; under = key;
      camera.setViewOffset(width - right, height - px, 0, 0, width, height);
    },
    /** It looks at its point (once a frame, and after a jump). */
    update() { controls?.update(); },
    /** May the person turn and zoom it? Decided in one place (app.js, issue 579). */
    get personCanMove() { return Boolean(controls?.enabled); },
    set personCanMove(on) { if (controls && controls.enabled !== Boolean(on)) controls.enabled = Boolean(on); },
  };
  return base;
}
