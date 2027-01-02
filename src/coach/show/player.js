// 教練層・表演 (docs/MODULES.md): one show playing. The rig takes the coach, the show's shots take the stage camera,
// its music goes to the sound-out device, its subtitle to the display's bottom bar. It knows nothing about levels:
// the flow (play-levels.js) tells it which show and venue, and asks whether it is over.
import { createArrival, BODY_MS } from './arrive.js?v=0.21.34';
import { named } from '../../show-kit/name.js?v=0.21.34';
import { reducedMotion } from '../../devices/display/motion.js?v=0.21.34';
import * as THREE from 'three';
import { seesHer, HER, lineIsClear, solids } from '../../show-kit/sight.js?v=0.21.34';
import { followHalves } from '../lesson/rig.js?v=0.21.34';
import { createShowRig } from './show-rig.js?v=0.21.34';
import { showDistance, SHOW_MAX_SPAN, EYES_OVER_HEAD, CROWN_OVER_HEAD, leastShift } from '../../devices/stage-camera/index.js?v=0.21.34';
import { onDocument } from '../../devices/touch/index.js?v=0.21.34';
import { versioned } from '../../versioned.js?v=0.21.34';
import { fromPack } from '../../show-kit/packed.js?v=0.21.34';
import { createSlots } from '../../devices/bars/index.js?v=0.21.34';
import { createWalkAside, reach } from './walk-aside.js?v=0.21.34';

// A show with sound waits for a tap when there has been none since the page loaded (issue 337): the
// phone plays no sound before one. Web Audio already running, or any tap before, and it starts at once.
export const showNeedsTap = ({ audio, tapped, context, ran = false }) => Boolean(audio && !tapped && !ran && context !== 'running');

// Issue 420: when the show's time is up, wait while the coach is still talking (at most `wait` ms past the end),
// then `breath` ms of quiet, before the screen changes. quietSince: when she was first found quiet (undefined:
// she has not been heard talking since the end, so there is nothing to wait for).
export const SHOW_END = { wait: 6000, breath: 800 };
// A page that stood still longer than STALL_AFTER (s) between two frames goes on STALL_STEP from where it stood (show player,
// stall()); a slow page, under STALL_AFTER a frame, keeps the clock and its music. At STALL_AFTER = STALL_STEP (0.19.162) a page
// drawing a frame every 1.5 s played 擂台摔角 at a third of its pace and pulled its music back every frame: not over in 150 s
// (0.20.3 web full test).
export const STALL_STEP = .5, STALL_AFTER = 2;
// The longest a show waits, before its clock starts, for its music and for what it brought to be ready (ms).
export const SHOW_READY_WAIT = 4000;
export const SHOW_GETTING_READY = '準備中…';
// Two frames: the one that draws the words, and the one after it (the first may come before they are laid out).
const painted = () => new Promise(r => { const f = globalThis.requestAnimationFrame; if (typeof f !== 'function') return r(); f(() => f(() => r())); setTimeout(r, 200); });
/** looking: the person has a picture of the show open (the photo from the tower): it is looked at and kept first (issue 2645). */
export function showEndHold({ now, until, speaking, quietSince, looking = false }, { wait, breath } = SHOW_END) {
  if (now < until || looking) return { done: false, quietSince: null };
  if (speaking && now < until + wait) return { done: false, quietSince: 0 };          // 0: talking, seen after the end
  if (quietSince == null) return { done: true, quietSince: null };                    // she was not talking at the end
  const since = quietSince || now;
  return { done: now - since >= breath || now >= until + wait + breath, quietSince: since };
}

const LATE = 1.5; // s: a line whose second is so little past is still said
/**
 * When the routine's second `at` comes in a show played in parts (its `cuts`: [[from, to], …]; none: all of it), in seconds of the show; null: in a part
 * left out. A part that begins right after it says it as it begins (frame()).
 */
export function playedAt(cuts, at) {
  if (!cuts) return at;
  let played = 0; for (const [from, to] of cuts) { if (at < to) return from - at < LATE ? played + Math.max(0, at - from) : null; played += to - from; }
  return null;
}

/** The lesson before a show goes on is over: done() each frame, true once her last words of it are said and a breath after. */
export function saidOut() {
  let since = null, quiet = 0;
  return { reset() { since = null; quiet = 0; }, done(speaking, now = performance.now()) { since ??= now; const hold = showEndHold({ now, until: since, speaking, quietSince: quiet }); quiet = hold.quietSince; if (hold.done) this.reset(); return hold.done; } };
}

// The glide from the show's last shot to the practice view, and the mat opening under her feet.
const GLIDE_STALL = 400, GLIDE_STEP = 50; // no frame for so long (ms): it goes on so little from where it stood
const SETTLE_MS = 1600, MAT_MS = 700, FACE = .16; // FACE: metres before her eyes for a shot from them (as kitten-look.js)
const LESSON_STANDS = 11; // metres before her: as far as the lesson's framing stands
const nearer = ({ pos, target }) => target.clone().lerp(pos, Math.min(1, LESSON_STANDS / pos.distanceTo(target)));
const CLOSE_UP_FROM = .5; // over SHOW_MAX_SPAN by this much, a shot is all its maker's
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * show() and venue(): the show and venue of the level on screen (the flow loads them). changed(): something the
 * panel shows changed (it waits for a tap, the tap came).
 */
// The music came with the level's pack (devices/net): never asked for a second time at the start of the show.
const soundFile = (base, id) => { const url = `${base}${id}/audio.mp3`, held = fromPack(url); return held === url ? versioned(url) : held; };

export function createShowPlayer({ document, scene, camera, controls, practiceView = null /* () => the lesson's front view (devices/stage-camera/practice-view.js) */, lessonView = null /* () => where the lesson's own framing would stand the camera now; null: the front view */, wayBack = null /* how far back the camera may go (flow/place-behind.js) */, onStage = () => true /* still the show's own bar on the screen (not the lesson's, laid out just before the show is left) */, stageCamera: stage, picture = null, slots = createSlots(document), sound = null, cheer = null, voice = { pause: () => false, resume() {} }, getCoach = () => null, coachReady = () => null, onFailure = () => {}, show, venue, onRuntime = () => {}, sayInTurn = () => {}, changed = () => {}, begun = () => {} /* the tap a show waited for has come */ }) {
  let fromEyes = false; // the picture is from her own eyes now (camera.eyes)
  let aside = null; // she walks aside while the show stands still (walk-aside.js, issue 1298)
  // The camera as the show's (devices/stage-camera): its shots go in only while the camera follows the show.
  const stageCamera = stage.as ? stage.as('show') : stage;
  // The show playing (null: none). until: when it is over on the clock (0: no show; Infinity: held or waiting).
  let playing = null, until = 0;
  const look = new THREE.Vector3();
  const B = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], P = new THREE.Vector3(), top = new THREE.Vector3(), aimed = new THREE.Vector3(), own = new THREE.Vector3(), middle = new THREE.Vector3();
  const L = new THREE.Vector3(), R = new THREE.Vector3(), H = new THREE.Vector3(), ray = new THREE.Raycaster(), STEP = .25; // ray: what is under the finger (issue 1298)
  const person = stageCamera.person;
  const now = () => performance.now();
  const seconds = () => (playing ? playing.held ?? (now() - playing.started) / 1000 : null);
  // A page that stood still (building the show's twins, a busy phone: 0.19.160's full test drew 2 frames in the first 29 s of
  // 擂台摔角) does not skip her show: past STALL_STEP between two frames, the show starts that much later, its music goes back
  // to where she is, the end moves with it (the same rule as her walk aside, walk-aside.js MOST_STEP, issue 1298).
  // The show's clock starts (or starts again, after a pause or a hold) only through runFrom: the frame before it does not
  // count as a stall (issue 578: no frames are drawn while the menu holds the show; the 23 s paused were taken for a page
  // standing still and the show went back from 7.96 s to 6.55 s).
  let lastFrame = null;
  const runFrom = (started) => { playing.started = started; lastFrame = null; until = endOf(started); };
  const stall = () => {
    const t = now(), gap = lastFrame == null ? 0 : t - lastFrame; lastFrame = t;
    if (!playing || playing.held != null || gap <= STALL_AFTER * 1000) return 0;
    const lost = gap - STALL_STEP * 1000; playing.started += lost; if (Number.isFinite(until)) until += lost;
    if (playing.audio) try { playing.audio.currentTime = Math.max(0, seconds()); } catch {}
    onRuntime('show', { phase: 'stall', code: `${Math.round(lost)}` });
    return lost;
  };

  // When a show started at that moment is over. One that asks (show-kit/play.js) has no end on the clock: it stays until
  // the flow goes on (the same as in gkmike's pull request 742).
  const endOf = started => (show().interactive ? Infinity : started + show().seconds * 1000);

  // Where she stands at the end of the show (hips over the ground) and which way she faces.
  function standing(rig) {
    rig.where('Hips', H); rig.where('LeftUpLeg', L); rig.where('RightUpLeg', R);
    const rx = R.x - L.x, rz = R.z - L.z; // her right; forward is it turned a quarter to the left
    return { x: H.x, z: H.z, heading: Math.hypot(rx, rz) > 1e-4 ? Math.atan2(rz, -rx) : 0 };
  }
  let settle = null, unroll = null, turning = null; // turning: { start, heading }, her turn on the spot from where the show left her to the lesson's front
  let arriving = null; // { start, body }: her joints from the show's last pose to the lesson's (arrive.js)
  /** Laid on the lesson's pose, each frame after app.js has set it. */
  function arrive(left) { if (!arriving) return; const k = Math.min(1, (now() - arriving.start) / BODY_MS); if (k >= 1) { arriving = null; } else arriving.body.lay(k * k * (3 - 2 * k), left); }
  /** Taken off again, before app.js sets the next. */
  function arriveOff() { arriving?.body.off(); }
  // On its side a phone's bottom bar lies over the picture (it hid her feet and the ball): the shot is framed above it.
  // The card of a show that asks lies at the right there (issue 2070): she glides to the middle of what it leaves, and back.
  let barAt = -Infinity, bar = 0, card = 0, beside = 0, movedAt = 0;
  function aboveBar() {
    const canvas = picture?.canvas; if (!canvas?.clientHeight) return;
    const t = now(); if (t - barAt > 200 && onStage()) { barAt = t; bar = slots.covers?.(canvas) || 0; card = slots.cardBeside?.(canvas) || 0; }
    beside = Math.abs(card - beside) < 1 ? card : beside + (card - beside) * Math.min(1, Math.max(0, t - movedAt) / 125); movedAt = t;
    stageCamera.underBar?.(bar, { width: canvas.clientWidth, height: canvas.clientHeight, right: beside });
  }
  function prepareBrought(brought) {
    if (!picture?.prepare || !brought.length) return Promise.resolve();
    const done = [];
    for (const o of brought) { o.visible = true; try { done.push(picture.prepare(o, camera, scene)); } catch { /* nothing to prepare */ } finally { o.visible = false; } }
    return Promise.all(done);
  }
  function wholePicture() { const canvas = picture?.canvas; barAt = -Infinity; card = beside = 0; if (canvas?.clientHeight) stageCamera.underBar?.(0, { width: canvas.clientWidth, height: canvas.clientHeight }); }
  // How far she has still to turn (radians): app.js, which poses her in the lesson, lays it on the lesson's own way.
  // The way to the mat stands still with the page: while the menu holds the picture, or the camera and its AI start (a second without a frame),
  // it had gone on by itself, and she was half as large again in one frame.
  // One such time, not every frame of a page that draws only one a second: that one keeps the clock.
  let glideAt = null, stood = false;
  function glideOn() {
    const t = now(), gap = glideAt == null ? 0 : t - glideAt, was = stood; glideAt = settle || turning || unroll || arriving ? t : null; if (gap > 0) stood = gap > GLIDE_STALL;
    if (gap > GLIDE_STALL && !was) for (const part of [settle, turning, unroll, arriving]) if (part) part.start += gap - GLIDE_STEP;
  }
  function turnLeft() { glideOn(); if (!turning) return 0; const k = Math.min(1, (now() - turning.start) * 1.6 / SETTLE_MS); if (k >= 1) turning = null; return turning ? wrapAngle(turning.heading) * (1 - k * k * (3 - 2 * k)) : 0; }
  function settleStep() {
    if (!settle) return;
    // To where the lesson itself will stand the camera, asked each frame: the picture's shape changes under way (the person's camera
    // comes on), and she moves. Her size goes evenly: place and lens each on their own way made her a third as large in the middle.
    const k = Math.min(1, (now() - settle.start) / SETTLE_MS), { shot } = settle, view = lessonView?.() || settle.view;
    // The show's shot may have stood for two people, and the picture is half as high once the lesson's own bars and the person's camera are
    // there: she was out of it for most of a second (夜市格鬥 skipped half way, issue 2197). On the way she is in the picture: where the
    // glide would not have her, it goes on from the first place that has.
    let e = Math.max(k * k * (3 - 2 * k), settle.from || 0); settleTo(e, shot, view); while (e < 1 && !inPicture()) settleTo(e = Math.min(1, e + .04), shot, view);
    settle.from = e; if (k >= 1) settle = null;
  }
  /** Is she in the picture now: her head and her hips between its sides, her head under its top? */
  function inPicture() {
    camera.updateMatrixWorld(true); const [x, y] = [.97, 1];
    // Where they are in the pose she is in now: 海洋生物館's lesson begins on hands and knees, and a head counted as standing was over the
    // top of the lesson's low picture, so the glide went to its end in one frame, she half as large again.
    const model = settle?.from == null ? null : getCoach()?.model;
    return [['Head', HER[0][1]], ['Hips', HER[1][1]]].every(([name, h]) => { const bone = model?.getObjectByName(name); (bone ? bone.getWorldPosition(P) : P.set(0, h, 0)).project(camera); return P.z < 1 && Math.abs(P.x) < x && P.y < y; });
  }
  /** The camera at e of the way (0-1) from the show's shot to the lesson's view. */
  function settleTo(e, shot, view) {
    const zoom = 1 + ((view.zoom ?? 1) - 1) * e, tan = fov => Math.tan(fov * Math.PI / 360), fov = shot.fov + (view.fov - shot.fov) * e;
    // Round her: what the show looked at, and what a lesson before a wall looks at, may lie metres behind her, and she went out of the picture on the way.
    const herAt = ({ pos, target }) => { const way = target.clone().sub(pos).normalize(), deep = P.set(0, HER[1][1], 0).sub(pos).dot(way); return deep > .5 ? pos.clone().addScaledVector(way, deep) : target; }, start = herAt(shot), end = herAt(view);
    const from = shot.pos.clone().sub(start), to = view.pos.clone().sub(end), high = (far, lens, z) => Math.max(1e-3, far * tan(lens) / z);
    const far = high(from.length(), shot.fov, 1) ** (1 - e) * high(to.length(), view.fov, view.zoom ?? 1) ** e * zoom / tan(fov);
    look.lerpVectors(start, end, e);
    stageCamera.copyPosition(from.normalize().lerp(to.normalize(), e).normalize().multiplyScalar(far).add(look));
    stageCamera.fov = fov; stageCamera.magnify = zoom; const canvas = picture?.canvas, size = view.shift || { width: canvas?.clientWidth || 1, height: canvas?.clientHeight || 1 }, off = shot.off || { x: 0, y: 0 }; stageCamera.shift((view.shift?.x || 0) * e + off.x * size.width * (1 - e), (view.shift?.y || 0) * e + off.y * size.height * (1 - e), size); stageCamera.project();
    if (controls) { stageCamera.copyTarget(look); stageCamera.update(); } else stageCamera.lookAt(look);
  }
  // The mat is put away while a show plays and opens from under her feet when it ends.
  // Only here is it said whether it lies there. A show hides it while it builds and puts back what it found when it goes,
  // and one skipped while it was still loading went after the lesson had begun: no mat from then on, also in the yoga hall.
  const practiceMat = () => scene.getObjectByName('Yoga2PracticeMat');
  let building = null;
  const layMat = () => { const mat = practiceMat(); if (mat) mat.visible = !playing && !building; };
  function unrollMat() {
    const mat = practiceMat(); if (!mat) return;
    building = null; layMat(); unroll = { mat, start: now(), scale: mat.userData.levelScale ||= mat.scale.clone() };
    unrollStep();
  }
  function unrollStep() {
    if (!unroll) return;
    const k = Math.min(1, (now() - unroll.start) / MAT_MS), e = 1 - (1 - k) ** 3, { mat, scale } = unroll;
    mat.scale.set(scale.x * Math.max(.02, e), scale.y, scale.z * Math.max(.02, e));
    if (k >= 1) unroll = null;
  }

  // The tap that starts a waiting show (anywhere on the page, or its button): from the start, with its sound.
  function begin() {
    if (!playing?.waitTap) return false;
    const start = playing.waitTap; playing.waitTap = null; stopListening();
    playing.held = null; playing.said = 0; runFrom(now());
    playing.audio = start();
    onRuntime('show', { phase: 'tapped', code: show().id }); begun(); changed();
    return true;
  }
  const tapEvents = ['touchend', 'click', 'keydown'];
  const onTap = () => { begin(); };
  let tapOff = [];
  function listenForTap() { stopListening(); tapOff = tapEvents.map(e => onDocument(document, e, onTap)); }
  function stopListening() { for (const off of tapOff) off(); tapOff = []; }

  // The show's own camera, checked every frame (issue 206: 「舞蹈表演，相機鏡頭要夠近」「所有的動作都要
  // check 相機的位置」): the camera is close enough for her, standing, to fill half the screen's
  // height (it comes closer along its line to her, so she stays where the show put her on the
  // screen), and unless the show is on a close-up of her face, her head and feet are on the screen.
  // Her feet are to be seen, not her ankles: with a camera above the floor her toes, in front, are lower in the picture (健身房's end on a phone
  // lying down: the ankles over the bar, the feet behind it; issue 2246).
  const sole = (side, out) => { const { BONES } = playing.rig, toe = `${side}ToeBase`; playing.rig.where(BONES?.[toe] ? toe : `${side}Foot`, out); if (BONES?.[toe]) out.y -= .03; };
  function keepBig() {
    const [head, left, right, hips] = B;
    playing.rig.where('Head', head); sole('Left', left); sole('Right', right); playing.rig.where('Hips', hips);
    camera.updateMatrixWorld(true);
    playing.rig.where('Neck', P); top.subVectors(head, P).setLength(CROWN_OVER_HEAD).add(head); // the top of her head, whichever way it is turned (issue 911)
    const ndc = () => [top, left, right].map(v => { P.copy(v).project(camera); return [P.x, P.y]; });
    let pts = ndc();
    const d = showDistance(camera.position.distanceTo(hips), camera.fov);
    if (d != null) { P.subVectors(camera.position, hips).setLength(d).add(hips); look.add(P).sub(camera.position); stageCamera.copyPosition(P); camera.updateMatrixWorld(true); pts = ndc(); }
    const tall = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
    // The picture is what the bar leaves of the canvas: her feet, or her shins, counted as shown under it (a phone lying down, a
    // computer), and where she is taller than that, aiming at her middle put her eyes over the top edge (夜市格鬥's 奧義, upright).
    const high = picture?.canvas?.clientHeight, open = high ? 1 - bar / high : 1, aim = (at, fits) => { leastShift(k => { aimed.lerpVectors(look, at, k); stageCamera.lookAt(aimed); camera.updateMatrixWorld(true); pts = ndc(); return fits(); }); look.copy(aimed); };
    // Larger than that is the shot's own close-up, left as it is. Between the two it goes over a little at a time: 擂台摔角's 金臂勾 on a
    // phone lying down grew past it and back, and the picture leapt a quarter of the screen down and up again.
    const whole = Math.min(1, (SHOW_MAX_SPAN - tall) / CLOSE_UP_FROM + 1);
    if (whole > 0) {
      middle.set(hips.x, (top.y + Math.min(left.y, right.y)) / 2, hips.z); own.copy(look);
      aim(middle, () => pts.every(([x, y]) => Math.abs(x) <= .95 && y <= .95 && y >= 1 - 1.9 * open));
      if (whole < 1) { look.lerpVectors(own, look, whole); stageCamera.lookAt(look); camera.updateMatrixWorld(true); pts = ndc(); }
    }
    if (pts[0][1] > .95 && Math.abs(pts[0][0]) <= 1) aim(head, () => pts[0][1] <= .95); // not all of her fits: her head does
    if (playing) playing.fit = { span: +(Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))).toFixed(2), moved: d != null };
  }

  return {
    dispose() { stopListening(); },
    get playing() { return Boolean(playing); },
    /** The picture is from her own eyes now (camera.eyes): nobody sees their own head, so app.js does not draw her. */
    get fromEyes() { return Boolean(playing) && fromEyes; },
    // Whether the show on screen waits for 點一下開始表演 (issue 337).
    get waitsForTap() { return Boolean(playing?.waitTap); },
    // A tap on the floor in a show (issue 1298): she walks there and back (walk-aside.js). → the walk ({ done, hold }) or null:
    // no show, a live game (the finger plays it), waiting for its first tap, already walking, or no floor of hers there.
    walkTo(x, y) {
      const place = venue();
      if (!playing || playing.player.live || playing.waitTap || aside || !place?.group) return null;
      const rig = playing.rig, parent = rig.stage.parent, off = rig.offset(), toShow = w => { const v = parent.worldToLocal(w.clone()); return { x: v.x + off.x, y: v.y, z: v.z + off.z }; };
      const toWorld = (x, y, z) => parent.localToWorld(new THREE.Vector3(x - off.x, y, z - off.z));
      const stood = standing(rig), feet = Math.min(rig.where('LeftToeBase', L).y, rig.where('RightToeBase', R).y) - .02;
      const here = toShow(new THREE.Vector3(stood.x, feet, stood.z)), from = { x: here.x, z: here.z, on: here.y, face: stood.heading * 180 / Math.PI };
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      const hits = ray.intersectObject(place.group, true).filter(h => h.object.visible !== false && h.face).map(h => ({ point: toShow(h.point), normal: h.face.normal.clone().transformDirection(h.object.matrixWorld) }));
      // How far she can go toward it: whether something is in the way is sight.js's to say (issue 907), asked every STEP metres.
      const things = solids(place.group), path = (a, b) => { const s0 = toWorld(a.x, a.on + .5, a.z), s1 = toWorld(b.x, a.on + .5, b.z), d = s0.distanceTo(s1); if (d < 1e-3) return Infinity; let clear = 0; for (let m = STEP; m < d + STEP; m += STEP) { const k = Math.min(m, d); if (!lineIsClear(s0, s0.clone().lerp(s1, k / d), things)) return clear; clear = k; } return Infinity; };
      const to = reach(from, hits, path);
      onRuntime('show', { phase: 'walk-aside', code: to ? `${to.x.toFixed(1)}:${to.z.toFixed(1)}` : 'no-floor' });
      if (!to) return null;
      aside = createWalkAside({ THREE, rig, from, to, now });
      return aside;
    },
    get walking() { return Boolean(aside && !aside.over); },
    // A show, the camera gliding to the mat: those move the camera, not the person or the map.
    // A show that asks: its act(), finish(), know() and acting (show-kit/play.js). null in any other show.
    get stage() { return playing?.player.act || playing?.player.live ? playing.player : null; },
    get busy() { return Boolean(playing || settle); },
    get until() { return until; },
    set until(ms) { until = ms; },
    // Where the show is now, in seconds (null outside a show), and whether it is held there.
    get time() { const s = seconds(); return s == null ? null : +s.toFixed(2); },
    get held() { return playing ? playing.held ?? null : null; },
    get adjust() { return playing ? person.value : null; },
    begin,

    // A ported show: the rig takes the coach, the show the camera; caption in the bottom bar. alive(): the level
    // that asked is still the one on screen. False: it could not start (the flow falls back to her own dance).
    async start(alive = () => true) {
      const coming = coachReady(); if (coming) { await coming; if (!alive()) return true; } // one is being put on just now
      const coach = getCoach(), theShow = show(), hall = venue();
      if (!coach?.model || !coach.rest) return false;
      const rig = createShowRig(coach);
      rig.begin();
      const mine = building = {}; layMat(); // opens again where the show ends
      const gone = () => { if (building === mine) building = null; layMat(); };
      rig.setOffset(hall?.mat?.x || 0, hall?.mat?.z || 0);
      let player; const stage = rig.stage?.parent, there = new Set(stage?.children);
      // The show's music is fetched and decoded while the show builds, and the show waits for it (at most 4 s): it then
      // starts with its music from 0. It used to start the music when it was decoded, at the show's time by then, and
      // the first 0.1–1.2 s of every show's music were never heard (the sound check on the phone, 2026-12-14).
      const base = document.documentElement.dataset.showsUrl || './shows/';
      const assetUrl = file => { const url = `${base}${theShow.id}/${file}`, held = fromPack(url); return held === url ? versioned(url) : held; };
      const musicSrc = theShow.assets?.audio ? soundFile(base, theShow.id) : null;
      const musicReady = musicSrc && sound?.prepare ? sound.prepare(musicSrc) : null;
      try { player = await theShow.build({ THREE, rig, venue: hall, dance: coach.pose || null, who: coach.who || (() => 'luna'), cheer, sound, assetUrl }); }
      catch (error) { rig.end(); gone(); onRuntime('level-error', { code: `show: ${String(error?.message || error).slice(0, 100)}` }); return false; }
      // Who the show brings (a foe, a double) stands in her place with arms spread until its first frame: unseen until then.
      const brought = (stage?.children || []).filter(o => !there.has(o) && o.visible); for (const o of brought) o.visible = false;
      // A pose turns a bone this coach has not: it stays still, and nobody is told but the debug bundle (issue 914).
      if (rig.missing.length) onFailure('levels', 'COACH_BONES_MISSING', { stage: theShow.id, error: new Error(rig.missing.join(' ').slice(0, 200)) });
      // Who the show brought, made ready before its clock starts (picture.prepare, as rooms and the town): its shaders made in
      // the background and its pictures on the GPU while it waits for its music. Its first frames had linked about 20 shaders
      // one after another, 0.1 s each, the show stuck 2.6 s at its start (Android sound check after levels 2–5, 0.20.4, 第 6 關).
      const ready = prepareBrought(brought);
      await Promise.race([Promise.all([musicReady, ready]), new Promise(r => setTimeout(r, SHOW_READY_WAIT))]);
      for (const o of brought) o.visible = true;
      // Then one real draw of a pixel, all it brought in view: the shaders as its frames draw them, shadows' too (compile() alone
      // made other ones: 0.20.6 still linked them again on its first frames, 3 s). Before its clock: not part of the show.
      // That draw can hold the page 2 s on a phone (the browser links ~30 shaders in it, Android 0.20.11 第 6 關, issue 1903): 「準備中…」
      // is put on the screen and painted first, so the tap is answered and the screen is not still for nothing.
      if (brought.length) { slots.caption.set(SHOW_GETTING_READY); await painted(); if (!alive()) { slots.caption.hide(); rig.end(); player.dispose?.(); gone(); return true; } }
      try { if (brought.length) picture?.drawOnePixel?.(scene, camera, brought); } catch { /* the frames make them */ }
      if (!alive()) { rig.end(); player.dispose?.(); gone(); return true; }
      // The show's soundtrack (public/shows/<id>/audio.mp3: MP3 plays in every browser; the open-source Chromium
      // on the Android test phone has no AAC, so the .m4a played nothing there, 2026-12-13 「沒聲音不對，立刻改」).
      let audio = null;
      const src = typeof Audio === 'function' ? musicSrc : null;
      const startAudio = () => { if (!src) return null; return sound ? sound.play(src, { at: () => (playing ? (now() - playing.started) / 1000 : 0), loop: Boolean(theShow.interactive), name: theShow.id }) : null; }; // no sound-out device (a test): a silent show
      // No tap yet since the page loaded (the person, issue 337: 「表演時點螢幕前沒有聲音」): the phone would
      // play the show silent. It waits at its first frame for 點一下開始表演; the tap starts it with sound.
      // A show that asks begins at once: its first choice is the tap that lets the music play.
      const waitTap = !theShow.interactive && showNeedsTap({ audio: Boolean(src && sound), tapped: sound?.tapped, context: sound?.context, ran: sound?.ran });
      if (!waitTap) audio = startAudio();
      const listening = voice.pause();
      lastFrame = null; // a new show: no frame of it yet
      playing = { rig, player, audio, listening, said: 0, started: now(), camera: { position: camera.position.clone(), fov: camera.fov, near: camera.near, target: controls?.target.clone() } };
      // The person's turn and zoom on top of the show's shots (issue 332), from zero for each show.
      runFrom(now());
      if (waitTap) { playing.held = 0; playing.waitTap = startAudio; until = Infinity; listenForTap(); onRuntime('show', { phase: 'wait-tap', code: theShow.id }); changed(); }
      onRuntime('show', { phase: 'start', code: theShow.id });
      return true;
    },

    stop() {
      // Left while the camera still glides to the mat: the glide and the mat are where they were going, now. The glide went on in
      // the town, over the town's lens, and the lens it was at then was kept as the yoga hall's.
      this.dropGlide(); turning = null; arriveOff(); arriving = null; if (unroll) { unroll.start = -Infinity; unrollStep(); }
      if (!playing) return;
      const { rig, player, camera: was, audio, listening } = playing;
      aside?.cancel(); aside = null;
      if (playing.waitTap) stopListening();
      // The camera goes back where the show found it, while it is still the show's (after this it is not).
      stageCamera.copyPosition(was.position); stageCamera.fov = was.fov; stageCamera.near = was.near; stageCamera.project();
      if (controls) { if (was.target) stageCamera.copyTarget(was.target); stageCamera.update(); }
      playing = null; wholePicture();
      sound?.stop?.();
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load?.(); }
      voice.resume(listening); // always: it lets go of the microphone hold (issue 219); the wish decides
      player.dispose?.(); rig.end();
      const mat = practiceMat(); building = null; layMat(); if (mat) { if (mat.userData.levelScale) mat.scale.copy(mat.userData.levelScale); }
      slots.caption.hide();
    },

    // Each animation frame while a ported show plays (app.js calls it instead of the course or play pose).
    frame() {
      if (!playing) return false;
      stall();
      const theShow = show(), place = venue();
      aboveBar();
      const s = seconds(), aspect = camera.aspect || 1;
      let { camera: c, caption, banner, venue: hall } = playing.player.frame(s, aspect);
      const walked = aside?.frame(aspect); if (walked && c.eyes) c = { ...c, look: walked.camera.look }; else if (aside?.over) aside = null; // her body is the walk's, the shot stays the show's
      followHalves(playing.rig.model); for (const o of playing.rig.stage.parent?.children || []) if (/^Yoga2Show(?:Foe|Double)$/.test(o.name)) followHalves(o); // her skin, and her double's, at the joints
      if (hall) place?.update?.(hall);
      // The announcer's lines at their seconds of the routine (spoken by the device).
      const says = theShow.says || []; playing.at = hall ? hall.t : null;
      while (hall && playing.said < says.length && hall.t >= says[playing.said][0]) { if (playing.held == null && hall.t - says[playing.said][0] < LATE) sayInTurn(named(says[playing.said][1])); playing.said++; }   // in turn: one never cuts the one before
      // The show's coordinates are the venue's; the venue sits shifted so its mat is at the origin.
      const ox = place?.mat?.x || 0, oz = place?.mat?.z || 0;
      // The show's own shot, near enough to her; then what the person changed, round her eyes as everywhere (stageCamera.laid).
      P.set(c.pos[0] - ox, c.pos[1], c.pos[2] - oz); look.set(c.look[0] - ox, c.look[1], c.look[2] - oz);
      const eyes = playing.rig.where('Head', H).toArray(); eyes[1] += EYES_OVER_HEAD;
      // Her own eyes (interface 1.7, camera.eyes; the person, 2026-12-19: 「數字門應該要有第一人稱視角」): the camera is in
      // front of her face, looking the way the show says; her head is behind it. The person's swipe turns her look round (left, right:
      // she turns; up, down: her head), their pinch is the lens, as when she looks at a kitten (issue 1298: 「左右滑動就是轉身，上下滑動就是頭」;
      // paused too); in a live game the finger plays the game (app.js whoMoves), so nothing of theirs is there to lay on.
      fromEyes = Boolean(c.eyes); // app.js: from her eyes she is not drawn (as for a kitten)
      if (c.eyes) { P.fromArray(eyes).addScaledVector(L.subVectors(look, P).normalize(), FACE); const own = stageCamera.fromEyes({ pos: P.toArray(), target: look.toArray() }); look.fromArray(own.target); stageCamera.copyPosition(P); stageCamera.copyTarget(look); /* the camera's own update looks at its target */ stageCamera.fov = 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * own.lens) * 180 / Math.PI; stageCamera.near = .02; stageCamera.project(); stageCamera.lookAt(look); }
      else {
      stageCamera.copyPosition(P); stageCamera.fov = c.fov; stageCamera.near = Math.min(camera.near, .05); stageCamera.project(); stageCamera.lookAt(look);
      if (!playing.player.live) keepBig(); // a live game's camera is its own (it looks down a track)
      stageCamera.cut(c.shot, c.song); // a camera that cuts from shot to shot: what the person turned goes with its shot
      // The show's own shot is where its maker placed it; what the person changed stops at a wall, as everywhere (stageCamera.laid).
      const view = stageCamera.laid({ pos: camera.position.toArray(), target: look.toArray(), placed: true }, eyes, c.reach ? { far: c.reach, setting: 1, round: c.round } : {}); // reach: a camera that cuts from shot to shot (show-kit/mv-camera.js) goes no farther, and takes no lesson's distance
      stageCamera.stand(view); place?.seen?.(camera.position); look.fromArray(view.target);
      }
      if (place?.environment?.texture) scene.environmentIntensity = place.environment.intensity;
      // The score line and the move on one bar line: kept apart, so a move is never read as the name before it (report 700).
      slots.caption.set(named([banner, caption].filter(Boolean).join('　｜　')));
      return true;
    },

    /** Its lines still to come: [{ in_seconds, text }] (flow/remote-speech.js). */
    get coming() {
      if (playing?.at == null) return []; const { says = [], cuts } = show() || {}, now = playedAt(cuts, playing.at) ?? 0;
      return says.slice(playing.said).map(([at, text]) => [playedAt(cuts, at), text]).filter(([at]) => at !== null).map(([at, text]) => ({ in_seconds: Math.max(0, Math.round((at - now) * 10) / 10), text: named(text) }));
    },

    // The show ends and the lesson begins where it left her (the person, 2026-12-11: 「表演完的地方就要剛好有
    // 瑜伽墊，就立刻做起瑜伽，要很自然的從表演轉換成瑜伽」). leave() stops the show and says where she stood and
    // what the camera saw; after the flow has put the practice view back, settleAt() moves the venue so that spot is
    // the origin, glides the camera from the show's last shot to the practice view, turns her to face it and opens
    // the mat under her feet.
    leave() {
      const place = venue()?.group?.position, end = playing ? { ...standing(playing.rig), ground: place && { x: place.x, z: place.z } } : null, body = end ? createArrival(playing.rig.model, end.heading) : null;
      // Its picture was framed in what the bar and the card leave of the canvas; the lesson's has the whole canvas. The glide starts from the same
      // picture: the lens as much wider, the middle as much higher. She grew by a quarter in one frame at every show's end, her legs behind the bar.
      const canvas = picture?.canvas, high = canvas?.clientHeight || 0, wide = canvas?.clientWidth || 0, off = high > bar && wide > beside ? { x: beside / 2 / wide, y: bar / 2 / high } : { x: 0, y: 0 }, fov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) / (1 - 2 * off.y)) * 180 / Math.PI;
      const shot = playing ? { pos: camera.position.clone(), target: (controls?.target || look).clone(), fov, off, eyes: fromEyes } : null;
      until = 0; this.stop(); // the lesson is a new scene: stageCamera.scene
      return { end, shot, body };
    },
    settleAt({ end, shot, body = null }) {
      glideAt = null; stood = false;
      const hall = venue();
      if (!end || !hall) { building = null; layMat(); return; }
      const front = practiceView?.(), was = hall.group.position.clone();
      // From where the place stood in the show's last picture: 沙灘排球 and 格鬥 had put it back to the lesson's by now, and it jumped 6.35 m (issue 2427).
      hall.group.position.x = (end.ground ?? was).x - end.x; hall.group.position.z = (end.ground ?? was).z - end.z; hall.group.updateMatrixWorld(true);
      // A wall or a window would stand before her there (the house's bathroom): the place's own lesson spot, with a cut
      // instead of the glide, as nothing leads from one to the other.
      // Glass before her in both (the tower's lift, skipped on its way up, and the railing on top): where the camera can stand farther back.
      const room = () => (wayBack && front ? wayBack(new THREE.Vector3(0, HER[0][1], 0), front.pos) : Infinity);
      // Or from where the lesson itself stands: upright, the plain front view is twice as far, behind 運動場's far stand: every show's end was a cut.
      const seen = () => [front.pos, nearer(front)].some(from => seesHer(from, { x: 0, z: 0 }, hall.group));
      if (front && !seen()) {
        const here = room();
        const spot = hall.mat || { x: 0, z: 0 }, there = hall.group.position.clone(); hall.group.position.set(-spot.x, was.y, -spot.z);
        if (seen() || room() > here + 1) { onRuntime('show', { phase: 'lesson-spot', code: 'view-blocked' }); settle = { start: -Infinity, shot: { pos: front.pos, target: front.target, fov: front.fov }, view: front }; settleStep(); unrollMat(); return; }
        hall.group.position.copy(there); hall.group.updateMatrixWorld(true);
      }
      shot.pos.x -= end.x; shot.pos.z -= end.z; shot.target.x -= end.x; shot.target.z -= end.z;
      // Issue 640: the glide ends at the lesson's own front view. It used to end where the camera was, but while the show
      // still has the camera the lesson cannot put its view there first, and the glide went from the show's close-up to
      // the same close-up.
      settle = { start: reducedMotion() ? -Infinity : now(), shot, view: front ? { pos: front.pos, target: front.target, fov: front.fov } : { pos: camera.position.clone(), target: controls ? controls.target.clone() : new THREE.Vector3(), fov: camera.fov } }; turning = { start: now(), heading: end.heading }; if (body && !reducedMotion() && !shot.eyes) arriving = { start: now(), body };
      if (shot.eyes) { settle.start = -Infinity; turning = null; } // out of her own eyes the way led through her head and shoulder: a cut
      settleStep();
      unrollMat();
    },
    // Each frame: the glide to the mat and the mat opening.
    step() { glideOn(); settleStep(); unrollStep(); },
    get turnLeft() { return turnLeft(); }, arrive, arriveOff,
    // The person touched the camera (2026-12-19: the person can always move it): the glide is done at once, theirs from there.
    /** She is taken elsewhere on the way: to its end, and the camera's own lens and middle back, before the next place sets its own. */
    dropGlide() { if (settle) { this.endGlide(); stageCamera.shift(); stageCamera.magnify = 1; } },
    endGlide() { if (settle) { settle.start = -Infinity; settleStep(); } },

    // Everything is paused (pause.js, issue 578): the show stands still where it is, its music too.
    pause() {
      if (!playing || playing.held != null || playing.waitTap) return false;
      const t = (now() - playing.started) / 1000;
      playing.pausedAt = t; playing.held = t; until = Infinity;
      try { playing.audio?.pause(); } catch {}
      playing.player.pause?.();
      onRuntime('show', { phase: 'pause', code: show().id });
      return true;
    },
    resume() {
      if (!playing || playing.pausedAt == null) return false;
      const t = playing.pausedAt; playing.pausedAt = null; playing.held = null;
      runFrom(now() - t * 1000);
      if (playing.audio) { try { playing.audio.currentTime = t; } catch {} try { playing.audio.play()?.catch?.(() => {}); } catch {} }
      playing.player.resume?.();
      onRuntime('show', { phase: 'resume', code: show().id });
      return true;
    },
    // Tests and checks: hold the show at s seconds (null lets it run on).
    hold(s) { if (!playing) return false; playing.held = s; playing.player.hold?.(s); if (playing.audio) { if (s == null) playing.audio.play().catch(() => {}); else { playing.audio.pause(); playing.audio.currentTime = s; } } if (s == null) runFrom(now()); else until = Infinity; return true; },
    // Checks: where the coach's head and feet are on the screen now (-1…1 is inside), during a show.
    probe() {
      if (!playing) return null;
      const at = name => { const p = playing.rig.where(name, new THREE.Vector3()).project(camera); return [+p.x.toFixed(3), +p.y.toFixed(3)]; };
      // Her posture in degrees (「人不能駝背」): back = how far the upper back bends from the lower
      // back (0 is one straight line), lean = the back from upright.
      const w = name => playing.rig.where(name, new THREE.Vector3()), [hips, spine, chest, neck] = ['Hips', 'Spine', 'Spine1', 'Neck'].map(w);
      const deg = (a, b) => Math.round(THREE.MathUtils.radToDeg(a.angleTo(b)));
      const low = chest.clone().sub(spine), high = neck.clone().sub(chest);
      const posture = { back: deg(low, high), lean: deg(neck.clone().sub(hips), new THREE.Vector3(0, 1, 0)) };
      return { head: at('Head'), left: at('LeftFoot'), right: at('RightFoot'), hips: at('Hips'), posture, fit: playing.fit || null, adjust: person.value };
    },
  };
}
