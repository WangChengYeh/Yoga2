// 教練層・表演 (docs/MODULES.md): one show playing. The rig takes the coach, the show's shots take the stage camera,
// its music goes to the sound-out device, its subtitle to the display's bottom bar. It knows nothing about levels:
// the flow (play-levels.js) tells it which show and venue, and asks whether it is over.
import * as THREE from 'three';
import { viewIsClear } from './clear-view.js?v=0.18.20';
import { createShowRig } from './show-rig.js?v=0.18.20';
import { showDistance, zoomShot, SHOW_MAX_SPAN, EYES_OVER_HEAD, createPersonAdjust } from '../../devices/stage-camera/index.js?v=0.18.20';
import { cameraZoom } from '../../devices/stage-camera/camera-settings.js?v=0.18.20';
import { setupShowGestures, onDocument } from '../../devices/touch/index.js?v=0.18.20';
import { versioned } from '../../versioned.js?v=0.18.20';
import { fromPack } from '../../show-kit/packed.js?v=0.18.20';
import { createSlots } from '../../devices/bars/index.js?v=0.18.20';

// A show with sound waits for a tap when there has been none since the page loaded (issue 337): the
// phone plays no sound before one. Web Audio already running, or any tap before, and it starts at once.
export const showNeedsTap = ({ audio, tapped, context, ran = false }) => Boolean(audio && !tapped && !ran && context !== 'running');

// Issue 420: when the show's time is up, wait while the coach is still talking (at most `wait` ms past the end),
// then `breath` ms of quiet, before the screen changes. quietSince: when she was first found quiet (undefined:
// she has not been heard talking since the end, so there is nothing to wait for).
export const SHOW_END = { wait: 6000, breath: 800 };
export function showEndHold({ now, until, speaking, quietSince }, { wait, breath } = SHOW_END) {
  if (now < until) return { done: false, quietSince: null };
  if (speaking && now < until + wait) return { done: false, quietSince: 0 };          // 0: talking, seen after the end
  if (quietSince == null) return { done: true, quietSince: null };                    // she was not talking at the end
  const since = quietSince || now;
  return { done: now - since >= breath || now >= until + wait + breath, quietSince: since };
}

// The glide from the show's last shot to the practice view, and the mat opening under her feet.
const SETTLE_MS = 1600, MAT_MS = 700;
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * show() and venue(): the show and venue of the level on screen (the flow loads them). changed(): something the
 * panel shows changed (it waits for a tap, the tap came).
 */
// The music came with the level's pack (devices/net): never asked for a second time at the start of the show.
const soundFile = (base, id) => { const url = `${base}${id}/audio.mp3`, held = fromPack(url); return held === url ? versioned(url) : held; };

export function createShowPlayer({ document, scene, camera, controls, practiceView = null /* () => the lesson's front view (devices/stage-camera/practice-view.js) */, wayBack = null /* how far back the camera may go (flow/place-behind.js) */, stageCamera: stage, picture = null, slots = createSlots(document), sound = null, voice = { pause: () => false, resume() {} }, getCoach = () => null, show, venue, onRuntime = () => {}, sayInTurn = () => {}, changed = () => {} }) {
  // The camera as the show's (devices/stage-camera): its shots go in only while the camera follows the show.
  const stageCamera = stage.as ? stage.as('show') : stage;
  // The show playing (null: none). until: when it is over on the clock (0: no show; Infinity: held or waiting).
  let playing = null, until = 0;
  let showGestures = null, adjustLogged = null;
  const look = new THREE.Vector3(), from = new THREE.Vector3();
  const B = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], P = new THREE.Vector3();
  const L = new THREE.Vector3(), R = new THREE.Vector3(), H = new THREE.Vector3();
  const person = stageCamera.person || createPersonAdjust();
  const now = () => performance.now();
  const seconds = () => (playing ? playing.held ?? (now() - playing.started) / 1000 : null);

  // When a show started at that moment is over. One that asks (show-kit/play.js) has no end on the clock: it stays until
  // the flow goes on (the same as in gkmike's pull request 742).
  const endOf = started => (show().interactive ? Infinity : started + show().seconds * 1000);

  // Where she stands at the end of the show (hips over the ground) and which way she faces.
  function standing(rig) {
    rig.where('Hips', H); rig.where('LeftUpLeg', L); rig.where('RightUpLeg', R);
    const rx = R.x - L.x, rz = R.z - L.z; // her right; forward is it turned a quarter to the left
    return { x: H.x, z: H.z, heading: Math.hypot(rx, rz) > 1e-4 ? Math.atan2(rz, -rx) : 0 };
  }
  let settle = null, unroll = null;
  // On its side a phone's bottom bar lies over the picture (it hid her feet and the ball): the shot is framed above it.
  let barAt = -Infinity, bar = 0;
  function aboveBar() {
    const canvas = picture?.canvas; if (!canvas?.clientHeight) return;
    if (now() - barAt > 500) { barAt = now(); bar = slots.covers?.(canvas) || 0; } stageCamera.underBar?.(bar, { width: canvas.clientWidth, height: canvas.clientHeight });
  }
  function wholePicture() { const canvas = picture?.canvas; barAt = -Infinity; if (canvas?.clientHeight) stageCamera.underBar?.(0, { width: canvas.clientWidth, height: canvas.clientHeight }); }
  function settleStep() {
    if (!settle) return;
    const k = Math.min(1, (now() - settle.start) / SETTLE_MS), e = k * k * (3 - 2 * k), { shot, view } = settle;
    stageCamera.lerpPosition(shot.pos, view.pos, e); stageCamera.fov = shot.fov + (view.fov - shot.fov) * e; stageCamera.project();
    look.lerpVectors(shot.target, view.target, e);
    if (controls) { stageCamera.copyTarget(look); stageCamera.update(); } else stageCamera.lookAt(look);
    if (settle.stage) { const turn = Math.min(1, k * 1.6), t = turn * turn * (3 - 2 * turn); settle.stage.rotation.y = wrapAngle(settle.heading) * (1 - t); settle.stage.updateMatrixWorld(true); }
    if (k >= 1) settle = null;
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
    playing.held = null; playing.started = now(); playing.said = 0; until = endOf(playing.started);
    playing.audio = start();
    onRuntime('show', { phase: 'tapped', code: show().id }); changed();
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
  function keepBig() {
    const [head, left, right, hips] = B;
    playing.rig.where('Head', head); playing.rig.where('LeftFoot', left); playing.rig.where('RightFoot', right); playing.rig.where('Hips', hips);
    camera.updateMatrixWorld(true);
    const ndc = () => [head, left, right].map(v => { P.copy(v).project(camera); return [P.x, P.y]; });
    let pts = ndc();
    const zoom = cameraZoom() * person.value.zoom, d = showDistance(camera.position.distanceTo(hips), camera.fov, zoom);
    // The point it looks at moves with it (the same view direction: the orbit's lookAt each frame keeps it).
    // Below 1x (issue 222) the camera already looks at her face: it comes in along that line instead,
    // so the face stays in the middle (along the line to her hips it slid down to her chest).
    // Only a little nearer, the shot may still look past her (a serve): then it comes in to her face, not to where it
    // looks, or she leaves the picture.
    if (zoom < 1) {
      const come = () => { if (d != null) { P.subVectors(camera.position, look).setLength(d).add(look); stageCamera.copyPosition(P); } stageCamera.lookAt(look); camera.updateMatrixWorld(true); pts = ndc(); };
      from.copy(camera.position); come();
      if (Math.abs(pts[0][0]) > .8 || Math.abs(pts[0][1]) > .8) { look.copy(head); stageCamera.copyPosition(from); come(); }
    }
    else if (d != null) { P.subVectors(camera.position, hips).setLength(d).add(hips); look.add(P).sub(camera.position); stageCamera.copyPosition(P); camera.updateMatrixWorld(true); pts = ndc(); }
    const tall = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
    if (zoom >= 1 && tall <= SHOW_MAX_SPAN && pts.some(([x, y]) => Math.abs(x) > .95 || Math.abs(y) > .95)) {
      look.set(hips.x, (head.y + Math.min(left.y, right.y)) / 2, hips.z); stageCamera.lookAt(look); camera.updateMatrixWorld(true);
    }
    if (playing) playing.fit = { span: +(Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))).toFixed(2), moved: d != null };
  }

  return {
    /** Takes the show's finger listeners off the picture (issue 656: a player made twice, in the tests, kept both). */
    dispose() { showGestures?.dispose(); showGestures = null; },
    get playing() { return Boolean(playing); },
    // Whether the show on screen waits for 點一下開始表演 (issue 337).
    get waitsForTap() { return Boolean(playing?.waitTap); },
    // A show, the camera gliding to the mat: those move the camera, not the person or the map.
    // A show that asks: its act(), finish(), know() and acting (show-kit/play.js). null in any other show.
    get stage() { return playing?.player.act || playing?.player.live ? playing.player : null; },
    get busy() { return Boolean(playing || settle); },
    get until() { return until; },
    set until(ms) { until = ms; },
    // Where the show is now, in seconds (null outside a show), and whether it is held there.
    get time() { const s = seconds(); return s == null ? null : +s.toFixed(2); },
    get held() { return playing ? playing.held ?? null : null; },
    get adjust() { return showGestures?.adjust || null; },
    resetAdjust() { person.reset(); },
    begin,

    // A ported show: the rig takes the coach, the show the camera; caption in the bottom bar. alive(): the level
    // that asked is still the one on screen. False: it could not start (the flow falls back to her own dance).
    async start(alive = () => true) {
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
      const musicSrc = theShow.assets?.audio ? soundFile(base, theShow.id) : null;
      const musicReady = musicSrc && sound?.prepare ? sound.prepare(musicSrc) : null;
      try { player = await theShow.build({ THREE, rig, venue: hall }); }
      catch (error) { rig.end(); gone(); onRuntime('level-error', { code: `show: ${String(error?.message || error).slice(0, 100)}` }); return false; }
      // Who the show brings (a foe, a double) stands in her place with arms spread until its first frame: unseen until then.
      const brought = (stage?.children || []).filter(o => !there.has(o) && o.visible); for (const o of brought) o.visible = false;
      if (musicReady) { await Promise.race([musicReady, new Promise(r => setTimeout(r, 4000))]); }
      for (const o of brought) o.visible = true;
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
      playing = { rig, player, audio, listening, said: 0, started: now(), camera: { position: camera.position.clone(), fov: camera.fov, near: camera.near, target: controls?.target.clone() } };
      if (controls) {
        // Who has the camera is decided in one place (app.js: the person, unless a show runs or everything is paused).
        // The show's camera is its own: the orbit's limits (angle, distance) would push it off her.
        playing.limits = { minPolarAngle: controls.minPolarAngle, maxPolarAngle: stageCamera.limits.maxPolarAngle, minDistance: controls.minDistance, maxDistance: controls.maxDistance };
        Object.assign(stageCamera.limits, { minPolarAngle: 0, maxPolarAngle: Math.PI, minDistance: 0, maxDistance: Infinity });
      }
      // The person's turn and zoom on top of the show's shots (issue 332), from zero for each show.
      showGestures ||= picture?.canvas ? setupShowGestures(picture.canvas, { person, enabled: () => Boolean(playing) && stageCamera.mine !== false, onChange: a => { if (playing) playing.adjustSet = (playing.adjustSet || 0) + 1; adjustLogged ||= setTimeout(() => { adjustLogged = null; if (playing) onRuntime('camera-set', { place: 'show', code: show()?.id, ...showGestures.adjust }); }, 600); } }) : null;
      person.reset(); // a new scene
      until = endOf(now());
      if (waitTap) { playing.held = 0; playing.waitTap = startAudio; until = Infinity; listenForTap(); onRuntime('show', { phase: 'wait-tap', code: theShow.id }); changed(); }
      onRuntime('show', { phase: 'start', code: theShow.id });
      return true;
    },

    stop() {
      if (!playing) return;
      const { rig, player, camera: was, audio, listening, limits } = playing;
      if (controls && limits) Object.assign(stageCamera.limits, limits);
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
      const theShow = show(), place = venue();
      aboveBar();
      const s = seconds(), aspect = camera.aspect || 1;
      const { camera: c, caption, banner, venue: hall } = playing.player.frame(s, aspect);
      if (hall) place?.update?.(hall);
      // The announcer's lines at their seconds of the routine (spoken by the device).
      const says = theShow.says || [];
      while (hall && playing.said < says.length && hall.t >= says[playing.said][0]) { if (playing.held == null && hall.t - says[playing.said][0] < 1.5) sayInTurn(says[playing.said][1]); playing.said++; }   // in turn: one never cuts the one before
      // The show's coordinates are the venue's; the venue sits shifted so its mat is at the origin.
      const ox = place?.mat?.x || 0, oz = place?.mat?.z || 0;
      // 相機遠近 (issue 222): the show's camera on its own line, zoom times as far; closer than 1x it
      // looks up towards her face.
      const adj = person.value, zoom = cameraZoom() * adj.zoom, head = zoom < 1 ? (playing.rig.where('Head', B[0]), [B[0].x, B[0].y + EYES_OVER_HEAD, B[0].z]) : null; // her eyes now
      const z = zoomShot([c.pos[0] - ox, c.pos[1], c.pos[2] - oz], [c.look[0] - ox, c.look[1], c.look[2] - oz], zoom, head);
      if (adj.turnDeg || adj.upDeg) z.pos = person.apply(z.pos, z.target, { withZoom: false }).pos;
      // Farther than the show's own shot, or turned: no farther than the wall (the show's own is where its maker put it).
      const turned = adj.turnDeg || adj.upDeg; P.set(...z.pos); look.set(...z.target);
      if (wayBack && (zoom > 1 || turned)) { const r = P.distanceTo(look), way = wayBack(look, P, { from: turned ? .6 : r / zoom, most: Math.max(40, r) }); if (way < r) P.sub(look).setLength(way).add(look); }
      stageCamera.copyPosition(P); stageCamera.fov = c.fov; stageCamera.near = Math.min(camera.near, .05); stageCamera.project();
      stageCamera.lookAt(look);
      if (!playing.player.live) keepBig(); // a live game's camera is its own (it looks down a track)
      if (controls) stageCamera.copyTarget(look);
      if (place?.environment?.texture) scene.environmentIntensity = place.environment.intensity;
      // The score line and the move on one bar line: kept apart, so a move is never read as the name before it (report 700).
      slots.caption.set([banner, caption].filter(Boolean).join('　｜　'));
      return true;
    },

    // The show ends and the lesson begins where it left her (the person, 2026-12-11: 「表演完的地方就要剛好有
    // 瑜伽墊，就立刻做起瑜伽，要很自然的從表演轉換成瑜伽」). leave() stops the show and says where she stood and
    // what the camera saw; after the flow has put the practice view back, settleAt() moves the venue so that spot is
    // the origin, glides the camera from the show's last shot to the practice view, turns her to face it and opens
    // the mat under her feet.
    leave() {
      const end = playing ? standing(playing.rig) : null, stage = playing?.rig.stage;
      const shot = playing ? { pos: camera.position.clone(), target: (controls?.target || look).clone(), fov: camera.fov } : null;
      until = 0; this.stop();
      return { end, stage, shot };
    },
    settleAt({ end, stage, shot }) {
      const hall = venue();
      if (!end || !hall) { building = null; layMat(); return; }
      const front = practiceView?.(), was = hall.group.position.clone();
      hall.group.position.x -= end.x; hall.group.position.z -= end.z; hall.group.updateMatrixWorld(true);
      // A wall or a window would stand before her there (the house's bathroom): the place's own lesson spot, with a cut
      // instead of the glide, as nothing leads from one to the other.
      if (front && !viewIsClear(hall.group, front.pos)) {
        const spot = hall.mat || { x: 0, z: 0 }, there = hall.group.position.clone(); hall.group.position.set(-spot.x, was.y, -spot.z);
        if (viewIsClear(hall.group, front.pos)) { onRuntime('show', { phase: 'lesson-spot', code: 'view-blocked' }); settle = { start: -Infinity, shot: { pos: front.pos, target: front.target, fov: front.fov }, view: front, stage, heading: 0 }; settleStep(); unrollMat(); return; }
        hall.group.position.copy(there); hall.group.updateMatrixWorld(true);
      }
      shot.pos.x -= end.x; shot.pos.z -= end.z; shot.target.x -= end.x; shot.target.z -= end.z;
      // Issue 640: the glide ends at the lesson's own front view. It used to end where the camera was, but while the show
      // still has the camera the lesson cannot put its view there first, and the glide went from the show's close-up to
      // the same close-up.
      settle = { start: now(), shot, view: front ? { pos: front.pos, target: front.target, fov: front.fov } : { pos: camera.position.clone(), target: controls ? controls.target.clone() : new THREE.Vector3(), fov: camera.fov }, stage, heading: end.heading };
      settleStep();
      unrollMat();
    },
    // Each frame: the glide to the mat and the mat opening.
    step() { settleStep(); unrollStep(); },

    // Everything is paused (pause.js, issue 578): the show stands still where it is, its music too.
    pause() {
      if (!playing || playing.held != null || playing.waitTap) return false;
      const t = (now() - playing.started) / 1000;
      playing.pausedAt = t; playing.held = t; until = Infinity;
      try { playing.audio?.pause(); } catch {}
      onRuntime('show', { phase: 'pause', code: show().id });
      return true;
    },
    resume() {
      if (!playing || playing.pausedAt == null) return false;
      const t = playing.pausedAt; playing.pausedAt = null; playing.held = null;
      playing.started = now() - t * 1000; until = endOf(playing.started);
      if (playing.audio) { try { playing.audio.currentTime = t; } catch {} try { playing.audio.play()?.catch?.(() => {}); } catch {} }
      onRuntime('show', { phase: 'resume', code: show().id });
      return true;
    },
    // Tests and checks: hold the show at s seconds (null lets it run on).
    hold(s) { if (!playing) return false; playing.held = s; if (playing.audio) { if (s == null) playing.audio.play().catch(() => {}); else { playing.audio.pause(); playing.audio.currentTime = s; } } if (s == null) { playing.started = now(); until = endOf(playing.started); } else until = Infinity; return true; },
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
      return { head: at('Head'), left: at('LeftFoot'), right: at('RightFoot'), hips: at('Hips'), posture, fit: playing.fit || null, adjust: showGestures?.adjust || null };
    },
  };
}
