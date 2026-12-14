// 娛樂模式的關卡 (docs/PLAY_LEVELS.md): the gates on the map, and one level's steps:
// enter (fade into the venue) → show → to the mat → lesson (the normal course engine with the
// level's lessons) → result → map. The steps are a pure reducer (play-levels-state.js); this
// file does what each step needs. Venues and shows are loaded only on entering a level.
import * as THREE from 'three';
import { LEVELS, VENUES, SHOWS } from './levels/index.js?v=0.17.64';
import { CHAPTERS } from './levels/chapters.js?v=0.17.64';
import { levelOrder, isOpen, currentChapter, chapterMap, routeTo, TOWN } from './level-layout.js?v=0.17.64';
import { loadProgress, saveProgress, recordDone } from './level-progress.js?v=0.17.64';
import { initialLevelState, reduceLevel } from './play-levels-state.js?v=0.17.64';
import { createGates } from './level-gates.js?v=0.17.64';
import { createShowRig } from './show-rig.js?v=0.17.64';
import { loading } from './show-kit/loading.js?v=0.17.64';
import { small, isPhone } from './show-kit/small.js?v=0.17.64';
import { register } from './show-kit/packed.js?v=0.17.64';
import { levelPrefetch } from './level-prefetch.js?v=0.17.64';
import { levelCourse } from './level-course.js?v=0.17.64';
import { showDistance, zoomShot, SHOW_MAX_SPAN, createStageCamera, adjustShot } from './devices/stage-camera/index.js?v=0.17.64';
import { cameraZoom } from './camera-settings.js?v=0.17.64';
import { setupShowGestures, onDocument } from './devices/touch/index.js?v=0.17.64';
import { versioned } from './versioned.js?v=0.17.64';
import { el } from './devices/display/dom.js?v=0.17.64';
import { createPicture } from './devices/display/picture.js?v=0.17.64';

// Every level open from the start (the person's choice, docs/PLAY_LEVELS.md): false = one after another.
// Beta (the person, 2026-12-11: 「Beta 版本，每個gate 都可以直接去，不卡gate dependency」): all open.
export const ALL_OPEN = true;
const FADE_MS = 250;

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
export function setupLevels({ document, scene, renderer = null, picture = renderer ? createPicture(renderer) : null, sound = null, voice = { pause: () => false, resume() {} }, quality = () => 'normal', camera, controls, stageCamera = createStageCamera({ camera, controls }), getCoach = () => null, playMode, course, getScores = () => null, storage = globalThis.localStorage, onRuntime = () => {}, onPhase = () => {}, say = () => {}, sayInTurn = say, speaking = () => false }) {
  const order = levelOrder(LEVELS, CHAPTERS);
  let progress = loadProgress(storage), state = initialLevelState(), chapter = currentChapter(order, progress.done);
  let showQuiet = null;
  // The menu's Demo (the person, 2026-12-14: 「menu 里边有一个叫 demo 的…把每一个关都走一次，然后走完就可以结束」).
  const demo = { on: false, run: 0 };
  let venue = null, venueSky = null, show = null, showUntil = 0, samples = [], token = 0, driving = false, soundBlocked = false;
  // A ported show playing (show-rig.js): it owns the coach and the camera each frame.
  let playing = null;
  // Play mode switched by the level itself (not by the person): playModeChanged ignores these.
  // The practice background, so play mode never keeps a venue's sky as the one to go back to.
  const practiceBackground = scene.background;
  const mode = on => { if (on && !playMode.active()) scene.background = practiceBackground; driving = true; try { playMode.setMode(on); } finally { driving = false; } };
  const gates = createGates(); playMode.world.add(gates.group);
  const $ = id => el(document, id), panel = $('level-panel'), fade = $('level-fade');
  const level = () => order.find(l => l.id === state.level) || null;
  const open = index => isOpen(order, progress.done, index, { all: ALL_OPEN });

  // The town on the map: a building per level; she goes in only when she stands at its door
  // (walked there by a tap, a button, 「第幾關」, or step by step by voice).
  let town = null, atDoor = null;
  // A fresh map counts the door she may still stand at as already used (back from a level that
  // was left while it loaded): she goes in again only after stepping away.
  let fresh = true;
  function drawMap() { town = chapterMap(order, chapter, progress.done, { all: ALL_OPEN }); gates.show(town); atDoor = null; fresh = true; }
  // On the map the camera stands high behind her, looking up the avenue, so the town shows as
  // streets and blocks (it follows her as she walks, play-mode.js).
  const MAP_ZOOM_OUT = 120, LEVEL_ZOOM_OUT = 40;
  // Pinching out on the map reaches the whole town, even on an upright phone (the person, 2026-12-12:
  // 「Zoom out 看不到全景圖」): the camera's 35° field is only about 16° wide there, and the town is
  // about 32 m across, so 120 m. Inside a level the old 40 m (beyond that is past the venue).
  // Farther than the usual map view, the camera also rises and looks down on the middle of the town,
  // so a pinch out ends in a bird's-eye view of every building, not more field in front of her.
  const TOWN_MIDDLE = new THREE.Vector3(0, 0, (TOWN.streets[0] + TOWN.streets.at(-1)) / 2), NEAR_VIEW = 32;
  let levelPolar = null, levelMaxPolar = null, levelNear = null, over = false;
  // The town's camera looks at a point on the ground: the practice room's lowest angle (104° from
  // straight down, fine for a target at her waist) took it under the street (issue 211, the person's
  // iPhone screenshot: houses seen from below). On the map it stays at least 11° above the ground.
  const MAP_MAX_POLAR = .44 * Math.PI;
  function polarLimits(onMap) {
    const min = onMap ? Math.min(levelPolar, .1) : levelPolar, max = onMap ? Math.min(levelMaxPolar, MAP_MAX_POLAR) : levelMaxPolar;
    if (controls.minPolarAngle !== min) stageCamera.limits.minPolarAngle = min;
    if (controls.maxPolarAngle !== max) stageCamera.limits.maxPolarAngle = max;
  }
  // From far away the 0.1 m near plane leaves too little depth precision: the sea and the road strips
  // flicker in bands. The near plane moves out with the distance, back when she is close again.
  const nearPlane = n => { if (Math.abs(camera.near - n) > 1e-3) { stageCamera.near = n; stageCamera.project(); } };
  function overview() {
    if (levelPolar === null) { levelPolar = controls.minPolarAngle; levelMaxPolar = controls.maxPolarAngle; levelNear = camera.near; }
    const onMap = state.phase === 'map' && !opening;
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
    if (!playMode.aim?.('street', { now: true })) { stageCamera.setTarget(me.x, 1, me.z); stageCamera.setPosition(me.x, 28, me.z + 15); stageCamera.update(); }
  }
  // 「俯瞰街景」 (camera overview): the bird's-eye view of the whole town, only on the map. The
  // camera goes out to the farthest distance; overview() turns it into the view from above.
  playMode.setOverview?.(() => {
    if (state.phase !== 'map' || !playMode.active()) return false;
    const off = camera.position.clone().sub(controls.target);
    stageCamera.copyPosition(controls.target).add(off.setLength(MAP_ZOOM_OUT)); stageCamera.update();
    return true;
  });
  // She walks to the level's door (or the next chapter's); the door does the rest (update).
  // While she walks, the level's files come down (level-prefetch.js); nothing is built until the door.
  // A phone loads the phone-size pictures (show-kit/small.js), in the download ahead and the venue.
  small.on = isPhone(document.defaultView || globalThis);
  // On the website each venue / show comes as one pack (data-packs-url, packs/; the apps read their
  // own files one by one).
  const prefetch = levelPrefetch({ base: document.documentElement?.dataset?.showsUrl || './shows/', packs: document.documentElement?.dataset?.packsUrl || null, small: () => small.on, register });
  // On the map the next two levels she has not done download ahead (the person, 2026-12-12:
  // 「進地圖就抓第一關，預抓兩關」), with their code; the one she walks to goes first.
  // The button at the top (play-mode.js: 離開瑜伽館 / 進入瑜伽館) says 回地圖 inside a level and takes
  // her back to the map (the person, 2026-12-12: 「進到每一關，上方還是寫進入瑜伽館，應該是回地圖」).
  const topButton = el(document, 'play-mode');
  // Every step of a level counts, the lesson too (there play mode is off: she teaches on the mat).
  const inLevel = () => state.phase !== 'map';
  onDocument(document, 'click', e => {
    if (!inLevel() || !e.target?.closest?.('#play-mode')) return;
    e.stopPropagation(); e.preventDefault(); dispatch({ type: 'map' });
  }, true);
  function topLabel() {
    if (!topButton) return;
    const text = inLevel() ? '回地圖' : playMode.active() ? '進入瑜伽館' : '離開瑜伽館';
    if (topButton.textContent !== text) topButton.textContent = text;
    // In the lesson play mode is off and the button would look greyed; inside a level it is the way out.
    const pressed = String(inLevel() || playMode.active());
    if (topButton.getAttribute('aria-pressed') !== pressed) topButton.setAttribute('aria-pressed', pressed);
  }
  let aheadKey = '';
  function downloadAhead() {
    if (!playMode.active() || state.phase !== 'map') return;
    const levels = order.filter(l => l.kind !== 'hall'), next = levels.filter(l => open(order.indexOf(l)) && !progress.done[l.id]);
    const two = [...next, ...levels.filter(l => !next.includes(l))].slice(0, 2), key = two.map(l => l.id).join(',');
    if (key === aheadKey) return;
    aheadKey = key; prefetch.ahead(two);
    for (const level of two) { VENUES[level.venue]?.().catch(() => {}); if (level.show) SHOWS[level.show]?.().catch(() => {}); }
  }
  // One rule for every move (the person, 2026-12-12: 「所有的邏輯要一致，離開某一關，要到地圖，再去
  // 另一關，去瑜伽館，也是先去地圖」): out of a level she first comes out on the map at its door,
  // then walks to the next building's door (a level, or the 瑜伽館) and goes in there.
  let afterMap = null;
  function viaMap(id) {
    if (state.phase === 'map') return walkTo(id);
    afterMap = id; dispatch({ type: 'map' }); return true;
  }
  const hallId = () => order.find(l => l.kind === 'hall')?.id;
  function walkTo(id) {
    const place = id.chapter ? town?.door : town?.gates.find(g => g.id === id);
    if (!place || !playMode.go(routeTo(playMode.state, place.spot))) return false;
    if (!id.chapter && LEVELS.find(l => l.id === id)?.kind !== 'hall') {
      const level = LEVELS.find(l => l.id === id);
      prefetch.start(level);
      // The level's code too (only imported, not run): its modules from the CDN were 18 s on a
      // phone on 4G when they started at the door, behind the files.
      VENUES[level.venue]?.().catch(() => {}); if (level.show) SHOWS[level.show]?.().catch(() => {});
    }
    return true;
  }
  // The venue and show of a level, loaded and built ahead (while she walks to its door), so the
  // dark screen at the door is short. One at a time; one not taken is freed.
  let prepared = null, entering = null;
  function prepare(here) {
    // The walk's download goes on (the same list is not started twice); the venue is built only
    // when it is done, so the loader finds every file in the cache instead of asking for it a
    // second time (iPhone, 4G: 152 requests for 62 files, the door 101 s).
    const files = prefetch.start(here);
    if (prepared?.id === here.id) return prepared;
    const old = prepared;
    if (old) old.promise.then(got => { if (!old.taken) got.venue.dispose?.(); }, () => {});
    const job = { id: here.id, taken: false };
    // Which code has arrived (shown at the door while waiting: an iPhone stopped before any file).
    job.code = { venue: false, show: !here.show };
    entering = job;
    job.promise = Promise.all([VENUES[here.venue]().then(m => { job.code.venue = true; mark('venue-code'); return m; }), here.show ? SHOWS[here.show]().then(m => { job.code.show = true; mark('show-code'); return m; }) : null])
      .then(async ([venueModule, showModule]) => {
        await files; mark('files');
        const venue = await venueModule.default.build({ THREE, renderer, quality: quality() });
        // A frame between building and warming: two short pauses in the walk, not one long one.
        await new Promise(done => requestAnimationFrame(() => done()));
        if (job.warm) await warm(venue);
        return { venue, show: showModule?.default || null };
      });
    job.promise.catch(() => {});
    prepared = job;
    return job;
  }
  // The venue's first frame is the slow one: its lights, fog and environment change every shader
  // in the scene (the coach's too), and its textures go up to the GPU. Do that work now, on the
  // map: put the venue in the scene for a moment, compile, upload, and take it out again.
  // iOS 27 links shaders about ten times slower than iOS 17: one blocking compile of the venue and
  // the coach under its lights took Safari past its limit and the 3D was dropped. The links start
  // here and run in the background (KHR_parallel_shader_compile); the venue leaves the scene while
  // they finish, and the one-pixel draw below comes after.
  async function warm(venue) {
    if (!renderer?.compile) return;
    const before = { fog: scene.fog, environment: scene.environment };
    const stage = () => { scene.add(venue.group); if (venue.fog) scene.fog = venue.fog; if (venue.environment?.texture) scene.environment = venue.environment.texture; };
    const unstage = () => { scene.remove(venue.group); scene.fog = before.fog; scene.environment = before.environment; };
    if (renderer.properties) {
      let materials = null;
      try { stage(); materials = picture.compile(scene, camera); } catch {} finally { unstage(); }
      await linked(materials);
    }
    try {
      stage();
      if (!renderer.properties) picture.compile(scene, camera);
      // One real draw into a single pixel of the screen (the next frame covers it): shadow maps,
      // reflections and the environment's conversion are only made on a draw. Same target as the
      // real frames, so the same shaders (a hidden render target would need a second set).
      const viewport = picture.getViewport(new THREE.Vector4()), scissor = picture.getScissor(new THREE.Vector4()), scissorOn = picture.getScissorTest();
      try { picture.setViewport(0, 0, 1, 1); picture.setScissor(0, 0, 1, 1); picture.setScissorTest(true); picture.draw(scene, camera); }
      finally { picture.setViewport(viewport); picture.setScissor(scissor); picture.setScissorTest(scissorOn); }
      venue.group.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]); });
    } catch {} finally { unstage(); }
  }
  function linked(materials, limit = 60000) {
    const waiting = new Set(materials || []), started = performance.now();
    return new Promise(done => {
      const check = () => {
        for (const m of waiting) { let ready = true; try { ready = renderer.properties.get(m)?.currentProgram?.isReady?.() ?? true; } catch {} if (ready) waiting.delete(m); }
        if (!waiting.size || performance.now() - started > limit) done(); else setTimeout(check, 30);
      };
      check();
    });
  }
  function take(here, { warm = false } = {}) { const job = prepare(here); job.warm = warm; prepared = null; job.taken = true; return job.promise; }
  // The door opening at the building while its level loads (the person, 2026-12-11: 「走路順，門口
  // 等久一點 -> 門慢慢打開，5sec（這時候就在努力算）」): DOOR_MS when the work is slow; once the
  // work is done the door finishes within DOOR_FINISH_MS.
  const DOOR_MS = 5000, DOOR_FINISH_MS = 600, DOOR_OPEN = -1.4;
  let opening = null, waiting = false;
  // The camera turns to the door in CAM_MS: half the buildings face away from the map's camera.
  const CAM_MS = 900;
  function openDoor(hinge, spot) {
    let resolve; const done = new Promise(r => { resolve = r; });
    let cam = null;
    if (spot && camera && controls) {
      const fx = Math.sin(spot.heading), fz = Math.cos(spot.heading);
      const toX = spot.x + fx * 5.5 + fz * 1.6, toZ = spot.z + fz * 5.5 - fx * 1.6;
      cam = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new camera.position.constructor(toX, 3.2, toZ), t1: new camera.position.constructor((spot.x + spot.cx) / 2, 1.3, (spot.z + spot.cz) / 2) };
    }
    opening = { hinge, cam, start: performance.now(), workDone: null, at: 0, resolve };
    return { done, workDone: () => { if (opening) { opening.workDone = performance.now(); opening.from = opening.at; } } };
  }
  function swingDoor() {
    if (!opening) return;
    const now = performance.now(), o = opening;
    let p = Math.min(1, (now - o.start) / DOOR_MS);
    if (o.workDone != null) p = Math.max(p, o.from + (1 - o.from) * Math.min(1, (now - o.workDone) / DOOR_FINISH_MS));
    o.at = p; o.hinge.rotation.y = DOOR_OPEN * (1 - (1 - p) * (1 - p));
    if (o.cam) {
      const c = Math.min(1, (now - o.start) / CAM_MS), e = c * c * (3 - 2 * c);
      stageCamera.lerpPosition(o.cam.p0, o.cam.p1, e); stageCamera.lerpTarget(o.cam.t0, o.cam.t1, e); stageCamera.update();
    }
    if (p >= 1) { opening = null; o.resolve(); }
  }
  // Each frame on the map: she stands at a door → in (or, closed, she says so once).
  function doors() {
    if (state.phase !== 'map' || !playMode.active() || !town) return;
    const me = playMode.state, near = [...town.gates, ...(town.door ? [town.door] : [])].find(p => Math.hypot(me.x - p.spot.x, me.z - p.spot.z) < TOWN.reach) || null;
    if (fresh) { fresh = false; atDoor = near; return; }
    if (near === atDoor) return;
    atDoor = near;
    if (!near) return;
    if (!near.open) { say(near.id ? `第 ${near.number} 關還沒開，先完成前一關。` : '下一章還沒開。'); return; }
    if (near.id) dispatch({ type: 'go', id: near.id });
    else { chapter = near.chapter; drawMap(); render(); }
  }
  // How long entering a level takes, step by step (ms from the door; levels.enterTimes).
  let enterTimes = null;
  // Each step also goes to the run log, so a report sent while stuck shows the last step reached.
  const mark = name => { if (!enterTimes) return; enterTimes[name] = Math.round(performance.now() - enterTimes.t0); onRuntime('level-step', { code: `${enterTimes.level}:${name}:${enterTimes[name]}:${loading.done}/${loading.total}` }); };
  // One line in the run log per entry, so a phone's own numbers come back with its diagnostics.
  const enterSummary = t => t && `${t.level} ${t.shown} ms: ${t.opened != null ? `door open ${t.opened} (work done ${t.ready}), ` : ''}dark ${t.faded}, built ${t.built}, first frame ${t.compiled - t.built}, fade-in ${t.shown - t.compiled}`;
  // The run log keeps short codes only (runtime-log.js): level:total:work:door:dark:built:frame:fadein, ms
  // (work and door are 0 when she did not come in by a door).
  function reportEnter() { const t = enterTimes; if (t) onRuntime('level-time', { phase: 'enter', code: [t.level, t.shown, t.ready ?? 0, t.opened ?? 0, t.faded, t.built, t.compiled - t.built, t.shown - t.compiled].join(':') }); }
  const wait = ms => new Promise(done => setTimeout(done, ms));
  async function fadeTo(dark) { fade?.classList.toggle('dark', dark); await wait(FADE_MS); }

  function setBackground() { if (venueSky != null) scene.background = new THREE.Color(venueSky); }
  // What a venue changes outside its own group (fog), put back when it goes.
  let sceneBefore = null;
  function leaveVenue() {
    stopShow(); showUntil = 0;
    if (venue) { scene.remove(venue.group); venue.dispose?.(); }
    if (sceneBefore) { scene.fog = sceneBefore.fog; scene.environment = sceneBefore.environment; scene.environmentIntensity = sceneBefore.environmentIntensity; sceneBefore = null; }
    venue = null; venueSky = null; show = null;
  }

  function dispatch(event) {
    // From inside a level, another level (or 下一關) is reached through the map.
    if (state.phase !== 'map' && event.type === 'go') return viaMap(event.id);
    if (state.phase === 'result' && event.type === 'next') { const next = order[order.indexOf(level()) + 1]; if (next) return viaMap(next.id); }
    // 第 1 關 is the yoga hall: at its door she goes back in (play mode off), not a level.
    // In the hall the lesson goes on by itself (issue 210), no 「繼續」 to press.
    if (event.type === 'go' && LEVELS.find(l => l.id === event.id)?.kind === 'hall') { if (playMode.active()) { mode(false); course.resume?.(); } return true; }
    const before = state;
    state = reduceLevel(state, event, { order, isOpenAt: open });
    if (state === before) return false;
    onRuntime('level', { phase: state.phase, code: state.level || 'map' });
    run(before);
    return true;
  }

  // What each step does when it starts.
  async function run(before) {
    const my = ++token, here = level();
    render();
    onPhase(state.phase, here);
    if (state.phase === 'map') {
      if (before.phase !== 'map') {
        await fadeTo(true); if (my !== token) return;
        leaveVenue(); course.leave();
        mode(true); playMode.setWorld(true); drawMap();
        // Out of a level: she comes out of its building's door onto the street in front of it,
        // facing away from the door (the person, 2026-12-11: 「出gate 居然回到地圖原點，應該是離開
        // building , 回到當初的入口」). The street's middle, not the door's ring: a building facing
        // north would hide her at its door from the camera.
        const door = before.level && town?.gates.find(g => g.id === before.level);
        if (door) playMode.place(door.spot.x, door.spot.street, door.spot.heading);
        mapView();
        await fadeTo(false); if (my !== token) return;
        if (afterMap) { const id = afterMap; afterMap = null; if (!walkTo(id)) dispatch({ type: 'go', id }); }
      }
      return;
    }
    if (state.phase === 'enter') {
      enterTimes = { level: here.id, t0: performance.now() };
      loading.done = loading.total = 0; waiting = false;
      // From the map: the building's door opens while the venue loads, builds and warms up
      // (the screen shows the town and the door the whole time); then a short fade.
      const hinge = before.phase === 'map' && playMode.active() ? gates.door(here.id) : null;
      const ready = take(here, { warm: Boolean(hinge) });
      if (hinge) {
        const door = openDoor(hinge, town?.gates.find(g => g.id === here.id)?.spot);
        const settled = ready.then(() => {}, () => {});
        // The door is open and the files are still coming (a slow phone network): say so, with how
        // many have come and 回地圖, instead of a still picture (the person: 「到这里就卡住了」).
        if (await Promise.race([settled.then(() => false), door.done.then(() => true)])) {
          if (my !== token) return;
          waiting = true; render(); mark('door-open-waiting');
          await settled;
          if (my !== token) { ready.then(got => got.venue.dispose?.(), () => {}); return; }
          waiting = false; render();
        }
        door.workDone(); mark('ready');
        await door.done; if (my !== token) { ready.then(got => got.venue.dispose?.(), () => {}); return; }
        mark('opened');
      }
      await fadeTo(true); if (my !== token) { ready.then(got => got.venue.dispose?.(), () => {}); return; }
      mark('faded');
      leaveVenue();
      try {
        const got = await ready;
        if (my !== token) { got.venue.dispose?.(); return; }
        venue = got.venue; show = got.show;
        mark('built');
      } catch (error) {
        onRuntime('level-error', { code: String(error?.message || error).slice(0, 120) });
        await fadeTo(false); dispatch({ type: 'map' }); return;
      }
      if (my !== token) { leaveVenue(); return; }
      scene.add(venue.group); venueSky = venue.sky ?? null;
      sceneBefore = { fog: scene.fog, environment: scene.environment, environmentIntensity: scene.environmentIntensity };
      if (venue.fog) scene.fog = venue.fog;
      if (venue.environment?.texture) { scene.environment = venue.environment.texture; scene.environmentIntensity = venue.environment.intensity; }
      // The venue's lesson spot (mat) is the world's origin, where the course and the practice camera are.
      const spot = venue.mat || { x: 0, z: 0 }; venue.group.position.set(-spot.x, 0, -spot.z);
      // The coach starts at the venue's centre: play mode again, without the open map.
      mode(false); mode(true); playMode.setWorld(false); setBackground();
      // A new place, a new camera (issue 206: 「離開一個場域，相機位置要重設」): close in front of
      // her at the venue's centre, not where the door left it in the town. A show takes it from here;
      // after the show the glide to the mat ends here too.
      playMode.aim?.('close', { now: true });
      progress = { ...progress, last: here.id }; saveProgress(progress, storage);
      mark('placed');
      // Draw the venue once while the screen is still dark: its first frame (shaders, textures)
      // is the slow one, and the fade-in after it then runs smoothly.
      try { picture.draw(scene, camera); } catch {}
      mark('compiled');
      await fadeTo(false); if (my !== token) return;
      mark('shown');
      dispatch({ type: 'entered' });
      return;
    }
    if (state.phase === 'show') {
      mark('show');
      // The last show's end time must not end this one: left for the map in the middle of a show,
      // it was still set (and long past) when the next level's show began, and while that show was
      // still loading its music the frame loop saw "the show is over" and went to the lesson
      // (issue 575: 「表演突然不見，直接瑜伽」).
      showUntil = 0;
      if (show.build && await startShow(my)) { mark('playing'); requestAnimationFrame(() => requestAnimationFrame(() => { mark('drawn'); reportEnter(); })); return; }
      // A dance show (or a ported one that could not start): the coach's own dance.
      playMode.run([{ name: 'dance', arguments: { style: show.dance || 'happy', seconds: show.seconds || 10 } }]);
      showUntil = performance.now() + (show.seconds || 10) * 1000;
      return;
    }
    if (state.phase === 'to-mat') {
      // Where the show leaves her becomes the mat (the person, 2026-12-11: 「表演完的地方就要剛好有
      // 瑜伽墊，就立刻做起瑜伽，要很自然的從表演轉換成瑜伽」): the venue moves so that spot is the
      // origin, the camera glides from the show's last shot to the practice view, she turns to face
      // it and the mat opens under her feet.
      const end = playing ? standing(playing.rig) : null, stage = playing?.rig.stage;
      const shot = playing ? { pos: camera.position.clone(), target: (controls?.target || look).clone(), fov: camera.fov } : null;
      showUntil = 0; stopShow();
      mode(false); setBackground();
      if (end && venue) {
        venue.group.position.x -= end.x; venue.group.position.z -= end.z; venue.group.updateMatrixWorld(true);
        shot.pos.x -= end.x; shot.pos.z -= end.z; shot.target.x -= end.x; shot.target.z -= end.z;
        settle = { start: performance.now(), shot, view: { pos: camera.position.clone(), target: controls ? controls.target.clone() : new THREE.Vector3(), fov: camera.fov }, stage, heading: end.heading };
        settleStep();
        unrollMat();
      }
      // The course pack's courses in order: 第 2 關 its first course, 第 3 關 the second… (level-course.js).
      const taught = levelCourse(here.number);
      course.use({ id: `level:${here.id}`, name: taught ? `${here.name}・${taught.name}` : here.name, lessons: taught?.lessons || [] });
      samples = [];
      dispatch({ type: 'at-mat' });
      return;
    }
    if (state.phase === 'lesson') { course.start(); return; }
    if (state.phase === 'result') {
      const avg = key => { const v = samples.map(s => s?.[key]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const scores = { inFrame: avg('inFrame'), match: avg('match') };
      // The menu's Demo walks every level: it does not count as the person's own (their progress stays as it was).
      if (!demo.on) { progress = recordDone(progress, here.id, scores); saveProgress(progress, storage); }
      chapter = currentChapter(order, progress.done);
      mode(true); playMode.setWorld(false); setBackground();
      playMode.aim?.('close', { now: true });
      playMode.run([{ name: 'jump', arguments: { times: 2 } }]);
      render(scores);
      const next = order[order.indexOf(here) + 1];
      say(demo.on ? `第 ${here.number} 關完成了！` : `第 ${here.number} 關完成了！${next ? `可以說「下一關」去${next.name}，或說「回地圖」。` : '全部的關卡都完成了。'}`);
    }
  }

  // Where she stands at the end of the show (hips over the ground) and which way she faces.
  const L = new THREE.Vector3(), R = new THREE.Vector3(), H = new THREE.Vector3();
  function standing(rig) {
    rig.where('Hips', H); rig.where('LeftUpLeg', L); rig.where('RightUpLeg', R);
    const rx = R.x - L.x, rz = R.z - L.z; // her right; forward is it turned a quarter to the left
    return { x: H.x, z: H.z, heading: Math.hypot(rx, rz) > 1e-4 ? Math.atan2(rz, -rx) : 0 };
  }
  // The glide from the show's last shot to the practice view, and her turn to face it.
  const SETTLE_MS = 1600, MAT_MS = 700;
  let settle = null, unroll = null;
  function settleStep() {
    if (!settle) return;
    const k = Math.min(1, (performance.now() - settle.start) / SETTLE_MS), e = k * k * (3 - 2 * k), { shot, view } = settle;
    stageCamera.lerpPosition(shot.pos, view.pos, e); stageCamera.fov = shot.fov + (view.fov - shot.fov) * e; stageCamera.project();
    look.lerpVectors(shot.target, view.target, e);
    if (controls) { stageCamera.copyTarget(look); stageCamera.update(); } else stageCamera.lookAt(look);
    if (settle.stage) { const turn = Math.min(1, k * 1.6), t = turn * turn * (3 - 2 * turn); settle.stage.rotation.y = wrapAngle(settle.heading) * (1 - t); settle.stage.updateMatrixWorld(true); }
    if (k >= 1) settle = null;
  }
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  // The mat is put away while a show plays and opens from under her feet when it ends.
  const practiceMat = () => scene.getObjectByName('Yoga2PracticeMat');
  function unrollMat() {
    const mat = practiceMat(); if (!mat) return;
    mat.visible = true; unroll = { mat, start: performance.now(), scale: mat.userData.levelScale ||= mat.scale.clone() };
    unrollStep();
  }
  function unrollStep() {
    if (!unroll) return;
    const k = Math.min(1, (performance.now() - unroll.start) / MAT_MS), e = 1 - (1 - k) ** 3, { mat, scale } = unroll;
    mat.scale.set(scale.x * Math.max(.02, e), scale.y, scale.z * Math.max(.02, e));
    if (k >= 1) unroll = null;
  }

  // A ported show: the rig takes the coach, the show the camera; caption over the stage.
  async function startShow(my) {
    const coach = getCoach();
    if (!coach?.model || !coach.rest) return false;
    const rig = createShowRig(coach);
    rig.begin();
    const mat = practiceMat(); if (mat) mat.visible = false; // opens again where the show ends
    rig.setOffset(venue?.mat?.x || 0, venue?.mat?.z || 0);
    let player;
    // The show's music is fetched and decoded while the show builds, and the show waits for it (at most 4 s): it then
    // starts with its music from 0. It used to start the music when it was decoded, at the show's time by then, and
    // the first 0.1–1.2 s of every show's music were never heard (the sound check on the phone, 2026-12-14).
    const musicSrc = show.assets?.audio ? versioned(`${document.documentElement.dataset.showsUrl || './shows/'}${show.id}/audio.mp3`) : null;
    const musicReady = musicSrc && sound?.prepare ? sound.prepare(musicSrc) : null;
    try { player = await show.build({ THREE, rig, venue }); }
    catch (error) { rig.end(); onRuntime('level-error', { code: `show: ${String(error?.message || error).slice(0, 100)}` }); return false; }
    if (musicReady) { await Promise.race([musicReady, new Promise(r => setTimeout(r, 4000))]); }
    if (my !== token) { rig.end(); player.dispose?.(); return true; }
    // The show's soundtrack (public/shows/<id>/audio.mp3: MP3 plays in every browser; the open-source Chromium
    // on the Android test phone has no AAC, so the .m4a played nothing there, 2026-12-13 「沒聲音不對，立刻改」); listening pauses while it plays, so
    // the music and the coach's lines are not heard as commands (the 跳過 button stays).
    let audio = null;
    const src = show.assets?.audio && typeof Audio === 'function' ? versioned(`${document.documentElement.dataset.showsUrl || './shows/'}${show.id}/audio.mp3`) : null;
    const startAudio = () => { if (!src) return null; return sound ? sound.play(src, { at: () => (playing ? (performance.now() - playing.started) / 1000 : 0) }) : null; }; // no sound-out device (a test): a silent show
    // No tap yet since the page loaded (the person, issue 337: 「表演時點螢幕前沒有聲音」): the phone would
    // play the show silent. It waits at its first frame for 點一下開始表演; the tap starts it with sound.
    const waitTap = showNeedsTap({ audio: Boolean(src && sound), tapped: sound?.tapped, context: sound?.context, ran: sound?.ran });
    if (!waitTap) audio = startAudio();
    const listening = voice.pause();
    playing = { rig, player, audio, listening, said: 0, started: performance.now(), camera: { position: camera.position.clone(), fov: camera.fov, near: camera.near, target: controls?.target.clone() } };
    if (controls) {
      // Who has the camera is decided in one place (app.js: the person, unless a show runs or everything is paused).
      // The show's camera is its own: the orbit's limits (angle, distance) would push it off her.
      playing.limits = { minPolarAngle: controls.minPolarAngle, maxPolarAngle: controls.maxPolarAngle, minDistance: controls.minDistance, maxDistance: controls.maxDistance };
      Object.assign(stageCamera.limits, { minPolarAngle: 0, maxPolarAngle: Math.PI, minDistance: 0, maxDistance: Infinity });
    }
    // The person's turn and zoom on top of the show's shots (issue 332), from zero for each show.
    showGestures ||= picture?.canvas ? setupShowGestures(picture.canvas, { enabled: () => Boolean(playing), onChange: a => { if (playing) playing.adjustSet = (playing.adjustSet || 0) + 1; adjustLogged ||= setTimeout(() => { adjustLogged = null; if (playing) onRuntime('camera-set', { place: 'show', code: show.id, ...showGestures.adjust }); }, 600); } }) : null;
    showGestures?.reset();
    showUntil = performance.now() + show.seconds * 1000;
    if (waitTap) { playing.held = 0; playing.waitTap = startAudio; showUntil = Infinity; listenForTap(); onRuntime('show', { phase: 'wait-tap', code: show.id }); render(); }
    onRuntime('show', { phase: 'start', code: show.id });
    return true;
  }
  // The tap that starts a waiting show (anywhere on the page, or its button): from the start, with its sound.
  function beginShow() {
    if (!playing?.waitTap) return false;
    const start = playing.waitTap; playing.waitTap = null; stopListening();
    playing.held = null; playing.started = performance.now(); playing.said = 0; showUntil = performance.now() + show.seconds * 1000;
    playing.audio = start();
    onRuntime('show', { phase: 'tapped', code: show.id }); render();
    return true;
  }
  const tapEvents = ['touchend', 'click', 'keydown'];
  const onTap = () => { beginShow(); };
  function listenForTap() { for (const e of tapEvents) document.addEventListener(e, onTap); }
  function stopListening() { for (const e of tapEvents) document.removeEventListener(e, onTap); }
  function stopShow() {
    if (!playing) return;
    const { rig, player, camera: was, audio, listening, limits } = playing;
    if (controls && limits) Object.assign(stageCamera.limits, limits);
    if (playing.waitTap) stopListening();
    playing = null;
    sound?.stop?.();
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load?.(); }
    voice.resume(listening); // always: it lets go of the microphone hold (issue 219); the wish decides
    player.dispose?.(); rig.end();
    const mat = practiceMat(); if (mat) { mat.visible = true; if (mat.userData.levelScale) mat.scale.copy(mat.userData.levelScale); }
    stageCamera.copyPosition(was.position); stageCamera.fov = was.fov; stageCamera.near = was.near; stageCamera.project();
    if (controls) { if (was.target) stageCamera.copyTarget(was.target); stageCamera.update(); }
    const caption = $('show-caption'); if (caption) caption.hidden = true;
  }
  // Each animation frame while a ported show plays (app.js calls it instead of the course or play pose).
  const look = new THREE.Vector3();
  let showGestures = null, adjustLogged = null;
  let pausedAt = null, pausedShow = false; // pause.js holds everything still
  const personAdjust = () => showGestures?.adjust || { turnDeg: 0, upDeg: 0, zoom: 1 };
  function frame() {
    if (!playing) return false;
    const s = playing.held ?? (performance.now() - playing.started) / 1000, aspect = camera.aspect || 1;
    const { camera: c, caption, banner, venue: hall } = playing.player.frame(s, aspect);
    if (hall) venue?.update?.(hall);
    // The announcer's lines at their seconds of the routine (spoken by the device).
    const says = show.says || [];
    while (hall && playing.said < says.length && hall.t >= says[playing.said][0]) { if (playing.held == null && hall.t - says[playing.said][0] < 1.5) sayInTurn(says[playing.said][1]); playing.said++; }   // in turn: one never cuts the one before
    // The show's coordinates are the venue's; the venue sits shifted so its mat is at the origin.
    const ox = venue?.mat?.x || 0, oz = venue?.mat?.z || 0;
    // 相機遠近 (issue 222): the show's camera on its own line, zoom times as far; closer than 1x it
    // looks up towards her face.
    const adj = personAdjust(), zoom = cameraZoom() * adj.zoom, head = zoom < 1 ? (playing.rig.where('Head', B[0]), B[0].y + .08) : null; // Head bone: the base of the head
    const z = zoomShot([c.pos[0] - ox, c.pos[1], c.pos[2] - oz], [c.look[0] - ox, c.look[1], c.look[2] - oz], zoom, head);
    if (adj.turnDeg || adj.upDeg) z.pos = adjustShot(z.pos, z.target, { turnDeg: adj.turnDeg, upDeg: adj.upDeg });
    stageCamera.setPosition(...z.pos); stageCamera.fov = c.fov; stageCamera.near = Math.min(camera.near, .05); stageCamera.project();
    look.set(...z.target); stageCamera.lookAt(look);
    keepBig();
    if (controls) stageCamera.copyTarget(look);
    if (venue?.environment?.texture) scene.environmentIntensity = venue.environment.intensity;
    const box = $('show-caption');
    if (box) {
      const text = [banner, caption].filter(Boolean).join('\n');
      box.hidden = !text; if (box.textContent !== text) box.textContent = text;
    }
    return true;
  }

  // The show's own camera, checked every frame (issue 206: 「舞蹈表演，相機鏡頭要夠近」「所有的動作都要
  // check 相機的位置」): the camera is close enough for her, standing, to fill half the screen's
  // height (it comes closer along its line to her, so she stays where the show put her on the
  // screen), and unless the show is on a close-up of her face, her head and feet are on the screen.
  const B = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], P = new THREE.Vector3();
  function keepBig() {
    const [head, left, right, hips] = B;
    playing.rig.where('Head', head); playing.rig.where('LeftFoot', left); playing.rig.where('RightFoot', right); playing.rig.where('Hips', hips);
    camera.updateMatrixWorld(true);
    const ndc = () => [head, left, right].map(v => { P.copy(v).project(camera); return [P.x, P.y]; });
    let pts = ndc();
    const zoom = cameraZoom() * personAdjust().zoom, d = showDistance(camera.position.distanceTo(hips), camera.fov, zoom);
    // The point it looks at moves with it (the same view direction: the orbit's lookAt each frame keeps it).
    // Below 1x (issue 222) the camera already looks at her face: it comes in along that line instead,
    // so the face stays in the middle (along the line to her hips it slid down to her chest).
    if (d != null && zoom < 1) { P.subVectors(camera.position, look).setLength(d).add(look); stageCamera.copyPosition(P); stageCamera.lookAt(look); camera.updateMatrixWorld(true); pts = ndc(); }
    else if (d != null) { P.subVectors(camera.position, hips).setLength(d).add(hips); look.add(P).sub(camera.position); stageCamera.copyPosition(P); camera.updateMatrixWorld(true); pts = ndc(); }
    const tall = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
    if (zoom >= 1 && tall <= SHOW_MAX_SPAN && pts.some(([x, y]) => Math.abs(x) > .95 || Math.abs(y) > .95)) {
      look.set(hips.x, (head.y + Math.min(left.y, right.y)) / 2, hips.z); stageCamera.lookAt(look); camera.updateMatrixWorld(true);
    }
    if (playing) playing.fit = { span: +(Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))).toFixed(2), moved: d != null };
  }
  // Each frame (from app.js): the show's end, the lesson's end and its scores.
  // Downloading (n / m files), then building (all files here, the phone busy making the venue).
  const loadingText = () => {
    const secs = enterTimes ? Math.round((performance.now() - enterTimes.t0) / 1000) : 0;
    const pre = prefetch.state();
    if (!loading.total && pre && !pre.done) return `下載場地中… ${(pre.got / 1e6).toFixed(1)} / ${pre.total ? (pre.total / 1e6).toFixed(1) : '…'} MB（${secs} 秒）`;
    if (!loading.total) {
      // Still loading code: which part, and the last script file that arrived.
      const c = entering?.code, last = (globalThis.performance?.getEntriesByType?.('resource') || []).filter(e => /\.m?js(\?|$)/.test(e.name)).pop();
      const name = last ? last.name.split('?')[0].split('/').slice(-2).join('/') : '';
      return `載入程式中… 場地${c?.venue ? '✓' : '…'} 表演${c?.show ? '✓' : '…'}（${secs} 秒）${name ? `\n最後到的：${name}` : ''}`;
    }
    return loading.done < loading.total ? `下載場地中… ${loading.done} / ${loading.total}（${secs} 秒）` : `蓋場地中…（${secs} 秒）`;
  };
  // While she teaches the panel sits bottom left, just above the hint and the course bar (whichever
  // is showing), so it covers neither her face nor them.
  let placed = 0;
  function placePanel() {
    if (!panel) return;
    if (!['to-mat', 'lesson'].includes(state.phase)) { panel.style.bottom = ''; return; }
    const box = panel.offsetParent?.getBoundingClientRect?.(); if (!box) return;
    const tops = ['stage-hint', 'stage-playback'].map($).filter(e => e && !e.hidden && e.getClientRects().length).map(e => e.getBoundingClientRect().top);
    const top = Math.min(box.bottom, ...tops);
    panel.style.bottom = `${Math.max(10, Math.round(box.bottom - top + 8))}px`;
  }
  function update() {
    if (++placed % 20 === 0) placePanel();
    swingDoor(); settleStep(); unrollStep();
    if (controls && playMode.active() && !playing) { const most = state.phase === 'map' ? MAP_ZOOM_OUT : LEVEL_ZOOM_OUT; if (controls.maxDistance !== most) stageCamera.limits.maxDistance = most; overview(); }
    // Out of the town (the yoga hall): the practice room's own angles again.
    else if (controls && !playMode.active() && !playing && levelPolar !== null) polarLimits(false);
    downloadAhead();
    topLabel();
    if (Boolean(sound?.blocked) !== soundBlocked) { soundBlocked = !soundBlocked; render(); }
    if (waiting && state.phase === 'enter') { const st = $('level-status'), text = loadingText(); if (st && st.textContent !== text) st.textContent = text; }
    doors();
    // The venue alive around the lesson too (crowd, boards), on its own clock.
    if (venue && !playing) { venue.update?.({ idle: performance.now() / 1000 }); if (venue.environment?.texture) scene.environmentIntensity = venue.environment.intensity; }
    // The show is over, but she may still be saying its last line (a phone speaks slower than the show's clock):
    // the screen waits for the sentence to end, then one breath more, before it changes to the lesson (issue 420,
    // the person: 「一句話沒講完整，就切畫面，很趕，要停一下」). Never longer than SHOW_END.wait after the end.
    if (pausedAt == null && state.phase === 'show' && showUntil && performance.now() >= showUntil) {
      const now = performance.now(), hold = showEndHold({ now, until: showUntil, speaking: Boolean(speaking()), quietSince: showQuiet });
      showQuiet = hold.quietSince;
      if (hold.done) { showQuiet = null; dispatch({ type: 'show-done' }); }
    } else showQuiet = null;
    if (state.phase === 'lesson') {
      if (course.playing()) samples.push(getScores());
      if (course.complete()) dispatch({ type: 'lesson-done' });
    }
  }

  // The panel over the stage: where we are and what can be pressed.
  function render(scores) {
    // The top button follows every change of phase at once, not only on a drawn frame: an idle 3D
    // loop left 回地圖 on the map after a level (release test, 2026-12-12).
    topLabel();
    if (!panel) return;
    const here = level(), title = $('level-title'), status = $('level-status'), buttons = $('level-buttons');
    // On the map only the town shows (the person, 2026-12-11: 「不需要上面的第一章關卡 list, 只要有地面」):
    // tap a building or say 「第 N 關」.
    panel.hidden = state.phase === 'map' || (state.phase === 'enter' && !waiting); // entering: the door, then dark
    panel.dataset.phase = state.phase;
    // The page knows the level's step: the course bar and its hints hide on the map and in a level
    // outside its lesson (style.css).
    document.documentElement.dataset.levelPhase = state.phase;
    placePanel();
    const button = (text, event, extra = {}) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.dataset.levelAction = event.type; Object.assign(b.dataset, extra); b.addEventListener('click', () => dispatch(event)); return b; };
    if (state.phase === 'map') {
      const map = chapterMap(order, chapter, progress.done, { all: ALL_OPEN });
      title.textContent = `${order.find(l => l.chapter === chapter)?.chapterName || ''} · 關卡`;
      status.textContent = '點一棟樓，教練走到門口就進去。';
      buttons.replaceChildren(...map.gates.map(g => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = `${g.number} ${g.name}${g.done ? ' ✓' : ''}`; b.dataset.levelAction = 'walk'; b.dataset.level = g.id; b.disabled = !g.open;
        b.addEventListener('click', () => { if (!playMode.active()) mode(true); walkTo(g.id); }); return b;
      }));
      return;
    }
    title.textContent = `第 ${here.number} 關 · ${here.name}`;
    const text = { enter: '進場中…', show: '教練表演中', 'to-mat': '走到瑜伽墊…', lesson: '上課中：跟著教練做', result: '過關！' }[state.phase];
    const fmt = v => (v == null ? '–' : v.toFixed(1));
    if (state.phase === 'enter' && waiting) { status.textContent = loadingText(); buttons.replaceChildren(); return; }
    status.textContent = state.phase === 'result' && scores ? `${text} 在鏡頭 ${fmt(scores.inFrame)} · 像教練 ${fmt(scores.match)}` : text;
    const list = [];
    if (state.phase === 'show') list.push(button('跳過', { type: 'skip' }));
    // The phone refused the show's sound (no tap yet): a button that starts it (any tap does too).
    if (state.phase === 'show' && playing?.waitTap) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '點一下開始表演'; b.dataset.levelAction = 'begin'; b.addEventListener('click', () => beginShow()); list.unshift(b); }
    else if (state.phase === 'show' && sound?.blocked) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '開啟聲音'; b.dataset.levelAction = 'sound'; b.addEventListener('click', () => { sound.resume(); render(); }); list.unshift(b); }
    if (state.phase === 'result') { if (order[order.indexOf(here) + 1]) list.push(button('下一關', { type: 'next' })); list.push(button('再一次', { type: 'again' })); }
    // 回地圖 is the button at the top right, not here (the person, 2026-12-12: 「左下不用回地圖，右上才是回地圖」).
    buttons.replaceChildren(...list);
  }

  // A tap on the 3D view while on the map: the gate under the finger.
  function tap(x, y) {
    if (state.phase !== 'map' || !playMode.active()) return false;
    const hit = gates.hit(x, y, camera);
    if (!hit) return false;
    if (hit.level) { if (!hit.open) say('這一關還沒開，先完成前一關。'); else walkTo(hit.level); return true; }
    if (hit.chapter) { if (hit.open) walkTo({ chapter: hit.chapter }); return true; }
    return false;
  }

  drawMap(); render();
  // While a door opens, a show plays or the camera glides to the mat, those move the camera.
  playMode.setHold?.(() => Boolean(opening || playing || settle));
  // 進入瑜伽館 (button, voice): she goes out to the map if she is in a level, walks to the 瑜伽館's
  // door and goes in there; already at that door, straight in. Not when a level switches play mode itself.
  playMode.setLeave?.(() => {
    const id = hallId(), hall = town?.gates.find(g => g.id === id);
    if (driving || !hall || (state.phase === 'map' && !playMode.active())) return null;
    if (state.phase === 'map') { const me = playMode.state; if (Math.hypot(me.x - hall.spot.x, me.z - hall.spot.z) < TOWN.reach) return null; }
    return viaMap(id) ? '好，走回瑜伽館。' : null;
  });
  return {
    // A level tool or phrase (coach-tools.js): what the coach says back, or null when it does not
    // apply now (then the phrase means something else, e.g. 「再一次」 in the lesson repeats the movement).
    command(step) {
      const at = state.phase, inLevel = at !== 'map';
      const firstOpen = () => order.find((l, i) => l.kind !== 'hall' && open(i) && !progress.done[l.id]) || order.find((l, i) => l.kind !== 'hall' && open(i));
      const goTo = level => {
        if (!level) return null;
        if (!open(order.indexOf(level))) return `第 ${level.number} 關還沒開，先完成第 ${level.number - 1} 關。`;
        // In a level: out to the map first, then she walks to the building's door.
        if (inLevel) { viaMap(level.id); return `好，先回地圖，再走去第 ${level.number} 關：${level.name}。`; }
        if (!playMode.active()) mode(true);
        if (!walkTo(level.id)) { dispatch({ type: 'go', id: level.id }); return `好，去第 ${level.number} 關：${level.name}。`; }
        return `好，走去第 ${level.number} 關：${level.name}。`;
      };
      switch (step.name) {
        case 'go_level': { const level = order[step.arguments.number - 1]; return level ? goTo(level) : `沒有第 ${step.arguments.number} 關，現在有 ${order.length} 關。`; }
        case 'next_level':
          if (at === 'result') { const next = order[order.indexOf(level()) + 1]; if (!next) return '這是最後一關了，可以說「回地圖」。'; dispatch({ type: 'next' }); return `好，先回地圖，再走去第 ${next.number} 關：${next.name}。`; }
          if (!inLevel) return goTo(firstOpen());
          return null;
        case 'back_to_map':
          if (!inLevel) { if (!playMode.active()) mode(true); render(); return playMode.active() ? '已經在關卡地圖了。' : null; }
          dispatch({ type: 'map' }); return '好，回到關卡地圖。';
        case 'again_level':
          if (at !== 'result') return null;
          dispatch({ type: 'again' }); return '好，這一關再做一次。';
        default: return null;
      }
    },
    showNeedsTap,
    // Whether the show on screen waits for 點一下開始表演 (issue 337).
    get showWaitsForTap() { return Boolean(playing?.waitTap); },
    // The apps' self-tests (one check for every platform): level 1 from the map to its lesson and back.
    // showMs: how long the show may take to start (a phone: 60 s; the release test's Chrome draws
    // with the CPU, where entering a level takes up to 90 s).
    async selfTest({ showMs = 60000 } = {}) {
      const started = performance.now(), wait = async (phase, ms) => { const end = performance.now() + ms; while (state.phase !== phase && performance.now() < end) await new Promise(r => setTimeout(r, 100)); return state.phase === phase; };
      const first = order.find(l => l.kind !== 'hall'), out = { level: first?.id, steps: [] }, step = (name, ok, detail) => out.steps.push({ name, ok, ...(detail ? { detail } : {}) });
      if (state.phase !== 'map') { dispatch({ type: 'map' }); await wait('map', 5000); }
      if (!playMode.active()) mode(true);
      this.command({ name: 'go_level', arguments: { number: first.number } });
      const showOk = await wait('show', showMs); step('show starts', showOk, state.phase);
      // How long the screen is dark or fading at the door (measured, not judged).
      step('entering takes', Number.isFinite(enterTimes?.shown), enterSummary(enterTimes) || 'not measured');
      // The show starts once its music is decoded (at most 4 s after it is built): wait for it.
      for (const end = performance.now() + 8000; showOk && !playing && performance.now() < end;) await new Promise(r => setTimeout(r, 100));
      step('the show drives the coach (rig)', showOk && Boolean(playing), show?.build ? 'ported show' : 'dance show');
      // Issue 332 (「表演也要可以改變相機角度」): a finger drag turns the show's camera, held at one second of it.
      if (showOk && playing && picture?.canvas) {
        const el = picture.canvas, held = playing.held, frames = n => new Promise(r => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
        this.holdShow(playing.held ?? (performance.now() - playing.started) / 1000); await frames(3);
        const before = camera.position.clone(), p = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 400, bubbles: true }));
        p('pointerdown', 100); for (let x = 120; x <= 220; x += 20) p('pointermove', x); p('pointerup', 220);
        // Up to a second for the camera to get there: three frames were too few on a busy phone (issue 429: turn
        // recorded, camera not yet moved).
        for (let n = 0; n < 60 && camera.position.distanceTo(before) <= .2; n++) await frames(1);
        const adj = showGestures?.adjust || null, moved = +camera.position.distanceTo(before).toFixed(2);
        step('issue 332: a drag turns the show camera', Boolean(adj && Math.abs(adj.turnDeg) > 10 && moved > .2), { adjust: adj, moved });
        showGestures?.reset(); if (playing) playing.held = held; if (held == null) this.holdShow(null);
      }
      dispatch({ type: 'skip' });
      const lessonOk = await wait('lesson', 8000); step('lesson starts', lessonOk && course.playing(), state.phase);
      dispatch({ type: 'map' });
      step('back to the map', await wait('map', 8000), state.phase);
      out.ok = out.steps.every(s => s.ok); out.ms = Math.round(performance.now() - started);
      return out;
    },
    dispatch, update, tap, render, frame,
    drivesCoach: () => Boolean(playing),
    // Tests and checks: hold the show at s seconds (null lets it run on).
    // Checks: where the coach's head and feet are on the screen now (-1…1 is inside), during a show.
    showProbe() {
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
    // Everything is paused (pause.js, issue 578): a show stands still where it is, its music too; a dance show's
    // end and whatever else waits on the clock here move on by the time it stood still.
    pause() { if (pausedAt != null) return; pausedAt = performance.now(); pausedShow = this.pauseShow(); },
    resume() {
      if (pausedAt == null) return;
      const stood = performance.now() - pausedAt; pausedAt = null;
      if (pausedShow) this.resumeShow(); else if (showUntil && Number.isFinite(showUntil)) showUntil += stood;
      pausedShow = false;
    },
    get paused() { return pausedAt != null; },
    pauseShow() {
      if (!playing || state.phase !== 'show' || playing.held != null || playing.waitTap) return false;
      const t = (performance.now() - playing.started) / 1000;
      playing.pausedAt = t; playing.held = t; showUntil = Infinity;
      try { playing.audio?.pause(); } catch {}
      onRuntime('show', { phase: 'pause', code: show.id });
      return true;
    },
    resumeShow() {
      if (!playing || playing.pausedAt == null) return false;
      const t = playing.pausedAt; playing.pausedAt = null; playing.held = null;
      playing.started = performance.now() - t * 1000; showUntil = playing.started + show.seconds * 1000;
      if (playing.audio) { try { playing.audio.currentTime = t; } catch {} try { playing.audio.play()?.catch?.(() => {}); } catch {} }
      onRuntime('show', { phase: 'resume', code: show.id });
      return true;
    },
    // Where the show is now, in seconds (null outside a show): the checks.
    get showTime() { return playing ? +(playing.held ?? (performance.now() - playing.started) / 1000).toFixed(2) : null; },
    holdShow(s) { if (!playing) return false; playing.held = s; if (playing.audio) { if (s == null) playing.audio.play().catch(() => {}); else { playing.audio.pause(); playing.audio.currentTime = s; } } if (s == null) { playing.started = performance.now(); showUntil = performance.now() + show.seconds * 1000; } else showUntil = Infinity; return true; },
    // Play mode turned on or off by hand (button, voice): the panel follows; leaving play mode inside a level ends it.
    // Returns true for the person's own switch, false when a level switched it (app.js: the hall's
    // lesson starts by itself only after the person's).
    playModeChanged(on) {
      // Back in the yoga room its angle limits come back at once: the map's (at least 11° above the
      // ground) left her front view 11° from above after a walk in the town (issue 457).
      if (!on && levelPolar !== null) polarLimits(false);
      if (driving) return false;
      // The person left play mode in a level, or turned it on during the lesson: the level ends.
      if (state.phase !== 'map' && (!on || state.phase === 'lesson')) {
        token++; showUntil = 0; leaveVenue(); course.leave(); state = initialLevelState(); fade?.classList.remove('dark');
        onRuntime('level', { phase: 'map', code: 'left' }); onPhase('map', null);
        if (on) { playMode.setWorld(true); drawMap(); } else scene.background = practiceBackground;
      }
      // 娛樂模式 just turned on, on the map: she walks out of the yoga hall's door (第 1 關) onto
      // the street in front of it, facing away from it (the person, 2026-12-12: 「離開瑜伽館的時候
      // 就要從瑜伽館門口離開」), then the view over the town. Standing at that door counts as used,
      // so she does not go straight back in.
      else if (on && state.phase === 'map') {
        const hall = town?.gates.find(g => g.kind === 'hall');
        if (hall) { playMode.place(hall.spot.x, hall.spot.street, hall.spot.heading); atDoor = null; fresh = true; }
        mapView();
      }
      render();
      return true;
    },
    inLevel: () => state.phase !== 'map',
    /**
     * Demo: every level once, in order (the yoga hall is 第 1 關's own room, not walked): she walks to its door, the
     * show plays, she teaches its lesson, and on to the next. After the last one: back to the map, and it ends.
     * It stops when the person leaves the level or the map themselves, or calls stopDemo(). Resolves to
     * { walked, of, stopped }. Timing knobs for tests: enterMs (to reach a level), levelMs (show + lesson), pauseMs.
     */
    async demo({ enterMs = 120000, levelMs = 15 * 60000, pauseMs = 1500, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
      const my = ++demo.run, alive = () => my === demo.run, list = order.filter((l, i) => l.kind !== 'hall' && open(i));
      const until = async (ok, ms) => { const end = performance.now() + ms; while (alive() && !ok() && performance.now() < end) await sleep(250); return alive() && ok(); };
      demo.on = true; onRuntime('demo', { phase: 'start', code: String(list.length) });
      let walked = 0, stopped = null;
      for (const l of list) {
        const said = this.command({ name: 'go_level', arguments: { number: l.number } });
        if (said) say(said);
        if (!await until(() => state.level === l.id && state.phase !== 'map', enterMs)) { stopped = alive() ? `enter ${l.id}` : 'stopped'; break; }
        // 'map' while waiting: the person left the level.
        if (!await until(() => state.phase === 'result' || state.phase === 'map', levelMs) || state.phase !== 'result') { stopped = alive() ? (state.phase === 'map' ? 'left' : `timeout ${l.id}`) : 'stopped'; break; }
        walked += 1;
        await sleep(pauseMs); await until(() => !speaking(), 10000);
      }
      const mine = alive();
      if (mine) { demo.run++; if (!stopped) { dispatch({ type: 'map' }); say(`Demo 結束，${walked} 關都走過了。`); } }
      demo.on = false;
      onRuntime('demo', { phase: stopped ? 'stopped' : 'done', code: stopped || String(walked) });
      return { walked, of: list.length, stopped };
    },
    stopDemo() { if (!demo.on) return false; demo.run++; return true; },
    get demoRunning() { return demo.on; },
    get enterTimes() { return enterTimes && { ...enterTimes, t0: undefined }; },
    get state() { return { ...state, chapter, showSeconds: playing || state.phase === 'show' ? show?.seconds ?? null : null, done: Object.keys(progress.done), levels: order.map(l => ({ id: l.id, number: l.number, name: l.name, chapter: l.chapter })) }; },
  };
}
