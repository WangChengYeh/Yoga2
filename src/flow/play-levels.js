// 娛樂模式的關卡 (docs/PLAY_LEVELS.md): the gates on the map, and one level's steps:
// enter (fade into the venue) → show → to the mat → lesson (the normal course engine with the
// level's lessons) → result → map. The steps are a pure reducer (play-levels-state.js); this
// file does what each step needs. Venues and shows are loaded only on entering a level.
import * as THREE from 'three';
import { LEVELS, VENUES, SHOWS, WITH_FILES, CHAPTERS } from './town-registry.js?v=0.21.38';
import { levelOrder, isLesson, isOpen, currentChapter, chapterMap, mapOf, TOWN, doorFront } from '../coach/roam/level-layout.js?v=0.21.38';
import { loadProgress, saveProgress, recordDone, justDone } from './level-progress.js?v=0.21.38';
import { initialLevelState, reduceLevel } from './play-levels-state.js?v=0.21.38';
import { createGates } from './level-gates.js?v=0.21.38';
import { loading } from '../show-kit/loading.js?v=0.21.38';
import { small, isPhone } from '../show-kit/small.js?v=0.21.38';
import { register, forget } from '../show-kit/packed.js?v=0.21.38';
import { levelPrefetch } from './level-prefetch.js?v=0.21.38';
import { levelCourse, allCourses } from './level-course.js?v=0.21.38';
import { createDissolve } from './dissolve.js?v=0.21.38';
import { createStageCamera } from '../devices/stage-camera/index.js?v=0.21.38';
import { el } from '../devices/display/dom.js?v=0.21.38';
import { createPicture } from '../devices/display/picture.js?v=0.21.38';
import { createMapView } from '../devices/stage-camera/map-view.js?v=0.21.38';
import { createShowPlayer, saidOut, showNeedsTap, SHOW_END, showEndHold } from '../coach/show/player.js?v=0.21.38';
import { createCurtain } from './curtain.js?v=0.21.38';
import { createPlaceBehind } from './place-behind.js?v=0.21.38';
import { createVenueLoader } from './level-venue.js?v=0.21.38';
import { createDoor } from './level-door.js?v=0.21.38';
import { createBars } from '../devices/bars/index.js?v=0.21.38'; import { createLevelPanel } from './level-panel.js?v=0.21.38';
import { createWayOut } from './way-out.js?v=0.21.38';
import { createTour } from './tour.js?v=0.21.38';
import { createWardrobe } from './wardrobe.js?v=0.21.38'; import { createCompany } from './company.js?v=0.21.38'; import { createPetShop } from './pet-shop.js?v=0.21.38'; import { createRooms, createClearPicture } from './rooms.js?v=0.21.38';
import { createLevelGame, sayable } from './level-game.js?v=0.21.38';
import { named } from '../show-kit/name.js?v=0.21.38';
import { createOverlook } from './overlook.js?v=0.21.38'; import { createLevelRoom } from './level-room.js?v=0.21.38';
import { createShowSaid, SHOW_PAUSE } from './show-said.js?v=0.21.38'; import { parseLevelPhrase } from '../coach/talk/coach-tools.js?v=0.21.38';
import { createPhoto } from './photo.js?v=0.21.38';
import { createLiveGame } from './live-game.js?v=0.21.38';
// The show's own rules live with its player; the tests and app.js read them from here as before.
export { showNeedsTap, SHOW_END, showEndHold };

// Every level open from the start (the person's choice, docs/PLAY_LEVELS.md): false = one after another.
// Beta (the person, 2026-12-11: 「Beta 版本，每個gate 都可以直接去，不卡gate dependency」): all open.
export const ALL_OPEN = true;

export function setupLevels({ pause = null /* flow/pause.js: the one pause; the show's 暫停 button holds it (report 699) */, document, scene, clothes = null /* coach/model/clothes.js */, buildings = null /* flow/my-buildings.js */, pets = null /* flow/my-pets.js */, mine = null /* flow/my-outfit.js */, edit = null /* flow/look-editor.js */, songs = null /* flow/my-songs.js */, coachName = () => null /* the name her GLB is kept under; null: Luna */, practiceView = null, lessonView = null, code = null /* devices/code: the app's code files (issue 627) */, onFailure = () => {}, selfProbe = null /* the self-test's look at the devices during a show (app.js) */, ledger = null, venueBytes = () => 0, renderer = null, picture = renderer ? createPicture(renderer) : null, sound = null, cheer = null, voice = { pause: () => false, resume() {}, over() {} /* a show is over: its lines too */ }, quality = () => 'normal', camera, controls, stageCamera = createStageCamera({ camera, controls }), getCoach = () => null, coachReady = () => null /* a coach being put on just now (coach-glb.js) */, playMode, course, getScores = () => null, storage = globalThis.localStorage, onRuntime = () => {}, onPhase = () => {}, say = () => {}, sayInTurn = say, sayMore = () => {} /* a story is told: more lines are coming (sound-out speech.expect) */, speaking = () => false }) {
  let order = levelOrder(LEVELS, CHAPTERS); // a new one when one of her own comes in (grown)
  let progress = loadProgress(storage), state = initialLevelState(), chapter = currentChapter(order, progress.done);
  let showQuiet = null, doneLine = null; const lastWords = saidOut(); // doneLine: 「第 N 關完成了」, in turn after the lesson's last words: the Tour hears it before it goes on
  // The menu's Tour and Yoga (tour.js). sent(): the person sends her somewhere, or begins a level again (a button, a word, a tap): the one that was on is over at once. What they do within a level (跳過, a choice, 暫停) leaves it on.
  const tour = createTour({ levels: () => order.filter((l, i) => l.kind === 'hall' || (isLesson(l) && open(i))), at: () => state, go: number => flow.command({ name: 'go_level', arguments: { number } }, 'tour'), taught: () => course.complete(), courses: allCourses, changed: () => render(), teach: (c, done) => { if (playMode.active()) mode(false); course.use({ id: `yoga:${c.id}`, from: c.id, name: `瑜伽館・${c.name}`, lessons: c.lessons, done }); course.start(); }, still: () => course.still?.(),
    inTown: () => playMode.active(), leaving: () => way.out, toTown: () => { outOfHall(); render(); }, stage: () => order.find(l => l.mv) || null, goIn: (id, still) => room.straightIn(id, still), dispatch: event => dispatch(event), say: text => say(text), speaking: () => Boolean(speaking()) || pausedAt != null || document.hidden || doneLine?.state === 'waiting', playing: () => course.playing(), onRuntime, pace: () => (pausedAt != null || document.hidden ? 0 : state.phase === 'lesson' || (state.phase === 'map' && !playMode.active() && !way.out) ? (course.playing() ? course.speed?.() ?? 1 : 0) : 1), lasts: () => course.lasts?.() ?? 0 }), sent = (by = 'person') => by !== 'tour' && tour.stop();
  let venue = null, show = null, samples = [], token = 0, driving = false, opening = false, soundBlocked = false;
  // Play mode switched by the level itself (not by the person): playModeChanged ignores these.
  // The practice background, so play mode never keeps a venue's sky as the one to go back to.
  const practiceBackground = scene.background;
  const aroundHer = () => { if (!player.playing) behind.alive(); if (venue) overlook.step(venue, town?.gates.find(g => g.id === state.level), { still: pausedAt != null }); };
  const mode = on => { if (on && !playMode.active()) scene.background = practiceBackground; driving = true; try { playMode.setMode(on); } finally { driving = false; } };
  // Out of the yoga hall, whoever asks (the button, Tour, 「去第 N 關」): out of its door (第 1 關), facing out (issues 1282, 1285; the person, 2026-12-12: 「離開瑜伽館的時候
  // 就要從瑜伽館門口離開」), with the view over the whole town as out of any building (issue 1317). Standing at that door counts as used, so she does not go straight back in.
  function atHallDoor() { const hall = town?.gates.find(g => g.kind === 'hall'), facing = hall ? hall.spot.heading : null; if (hall) { const at = doorFront(hall.spot); atDoor = null; fresh = true; playMode.place(at.x, at.z, facing); }
    mapView(facing, { wide: true }); }
  const outOfHall = () => { if (!playMode.active() && !way.out /* on her way out of a level she comes out by that one's door */) { mode(true); atHallDoor(); } };
  const gates = createGates({ slope: playMode.slope }); playMode.world.add(gates.group); const overlook = createOverlook({ world: playMode.world, houses: gates.group, alive: playMode.alive }); stageCamera.overlooks = () => overlook.view();
  const photo /* from the tower (photo.js): the show takes one by itself, the button at any time up there */ = createPhoto({ document, scene, picture, city: overlook.city, near: () => [venue?.group, getCoach()?.model, ...['Yoga2ShowThings', 'Yoga2Pet'].flatMap(n => scene.getObjectsByProperty('name', n))] /* all that stands round the camera up there (issue 1333: 「拍照畫面怎麼有腳架」) */, coach: getCoach, up: () => overlook.on && ['show', 'result'].includes(state.phase) && venue.high && !player.waitsForTap, changed: () => render(), onRuntime, onFailure: (...a) => onFailure(...a) });
  // The show of the level on screen (coach/show/player.js): it owns the coach and the camera while it plays.
  const behind = createPlaceBehind({ scene, stageCamera, practiceView }), dissolve = createDissolve({ document, picture, scene, camera });
  const player = createShowPlayer({ document, scene, camera, controls, practiceView, lessonView, wayBack: behind.wayBack, onStage: () => state.phase === 'show', stageCamera, picture, sound, cheer, voice, getCoach, coachReady, onFailure: (...a) => onFailure(...a), show: () => show, venue: () => venue, onRuntime, sayInTurn: t => { if (state.phase === 'show') sayInTurn(t); } /* left, it plays on till the screen is dark */, changed: () => render(), begun: () => { pause?.release(SHOW_PAUSE); if (pausedAt != null) pausedShow = player.pause(); } /* 「暫停」 said before its first tap; the menu open over it, or her answer: it stands with the rest */ });
  // A show that asks (level-game.js): it answers for the question, the choice and the ending.
  const game = createLevelGame({ stage: () => player.stage, say: sayInTurn, speaking: () => Boolean(speaking()), more: () => sayMore(), hush: () => voice?.pause?.(), changed: () => render(), lesson: () => dispatch({ type: 'game-lesson', by: 'game' }), ended: () => dispatch({ type: 'show-done', by: 'game' }), storage, onRuntime });
  const live /* a live show (real-time game, live-game.js); cur() is whichever game is on */ = createLiveGame({ document, storage, custom: songs, changed: () => render(), lesson: () => dispatch({ type: 'game-lesson', by: 'live' }), ended: () => dispatch({ type: 'show-done', by: 'live' }), onRuntime });
  const cur = () => live.on ? live : game, startGame = (here, opts) => (show.live ? live : game).start(show, here.id, { mv: tour.mv, ...opts });
  // The rooms (rooms.js): the Cosplay 館 (wardrobe.js), who can be the coach and what they wear; the 建築公司 (company.js), a building of one's own.
  const clearPicture = createClearPicture({ stageCamera, picture, bars: createBars(document), leaping: () => { const { doing, busy } = playMode.state || {}; return doing === 'jump' || Boolean(busy && !doing); } /* or is just about to: asked in the very frame she is told to */ }), wardrobe = createRooms({ kind: () => level()?.kind, say: text => say(text), wardrobe: createWardrobe({ clothes, mine, edit, current: coachName, say: text => say(text), here: () => level()?.kind === 'wardrobe', changed: () => render(), onRuntime, onFailure }), company: createCompany({ mine: buildings, say: text => say(text), here: () => level()?.kind === 'company', changed: () => render(), onRuntime, go: id => { const at = order.find(l => l.id === id); return at ? flow.command({ name: 'go_level', arguments: { number: at.number } }, 'company') : null; } }) , pets: pets && createPetShop({ pets, say: text => say(text), changed: () => render(), onRuntime }) });
  // The door of the building she goes in by (level-door.js).
  const room = createLevelRoom({ playMode, picture, sound, dark: on => fadeTo(on), inTown: () => state.phase === 'map' && !way.out, onto: () => mode(true), go: id => dispatch({ type: 'go', id }) }), doorway = createDoor({ camera, controls, stageCamera: stageCamera.as('map') });
  const level = () => order.find(l => l.id === state.level) || null;
  // The level after this one (the Cosplay 館 is no level to do).
  const after = here => order.slice(order.indexOf(here) + 1).find(isLesson);
  const open = index => isOpen(order, progress.done, index, { all: ALL_OPEN });

  // The town on the map: a building per level; she goes in only when she stands at its door
  // (walked there by a tap, a button, 「第幾關」, or step by step by voice).
  let town = null, atDoor = null;
  // Where she stands at a door: on its middle line, clear of its porch (level-gates.js, issue 703); the street spot before the map is drawn.
  const standAt = place => (place ? gates.stand(place) ?? place.spot : undefined);
  // A fresh map counts the door she may still stand at as already used (back from a level that
  // was left while it loaded): she goes in again only after stepping away.
  let fresh = true;
  function drawMap() { if (town?.chapter !== chapter) onRuntime('chapter', { phase: 'map', code: chapter }); town = chapterMap(order, chapter, progress.done, { all: ALL_OPEN }); gates.show(town); playMode.prepare?.(); atDoor = null; fresh = true; }
  // The map's camera (devices/stage-camera/map-view.js): the street view behind her, 「俯瞰街景」, and how
  // far and how low it goes there.
  const mapCam = createMapView({ stageCamera: stageCamera.as('map'), playMode, phase: () => state.phase, opening: () => doorway.opening });
  const { overview, mapView } = mapCam;
  // She walks to the level's door (or the next chapter's); the door does the rest (update).
  // While she walks, the level's files come down (level-prefetch.js); nothing is built until the door.
  // A phone loads the phone-size pictures (show-kit/small.js), in the download ahead and the venue.
  small.on = isPhone(document.defaultView || globalThis);
  // On the website each venue / show comes as one pack (data-packs-url, packs/; the apps read their
  // own files one by one).
  const prefetch = levelPrefetch({ withFiles: WITH_FILES, base: document.documentElement?.dataset?.showsUrl || './shows/', packs: document.documentElement?.dataset?.packsUrl || null, small: () => small.on, register, forget });
  // On the map the next two levels she has not done download ahead (the person, 2026-12-12:
  // 「進地圖就抓第一關，預抓兩關」), with their code; the one she walks to goes first.
  // The button at the top (level-panel.js owns it, issue 656): inside a level back to the map, else into or out of the town (act.top).
  // Every step of a level counts, the lesson too (there play mode is off: she teaches on the mat).
  const inLevel = () => state.phase !== 'map';
  let aheadKey = '';
  function downloadAhead() {
    if (!playMode.active() || state.phase !== 'map') return;
    const levels = order.filter(isLesson), next = levels.filter(l => open(order.indexOf(l)) && !progress.done[l.id]);
    const two = [...next, ...levels.filter(l => !next.includes(l))].slice(0, 2), key = two.map(l => l.id).join(',');
    prefetch.keep(two);   // the packs of other levels are let go (issue 678)
    if (key === aheadKey) return;
    aheadKey = key; prefetch.ahead(two);
    for (const level of two) { VENUES[level.venue]?.().catch(() => {}); if (level.show) SHOWS[level.show]?.().catch(() => {}); }
  }
  // Still in the yoga hall, the coach here: the next level's files already come down (the person, 2026-12-16:
  // 「要事先把 request 丢出来，而不要最后的时候才要」).
  function stockNext() {
    const levels = order.filter(isLesson), next = levels.find(l => open(order.indexOf(l)) && !progress.done[l.id]) || levels[0];
    if (next) void prefetch.stock([next]);
  }
  // One rule for every move (the person, 2026-12-12: 「所有的邏輯要一致，離開某一關，要到地圖，再去
  // 另一關，去瑜伽館，也是先去地圖」): out of a level she first comes out on the map at its door,
  // then walks to the next building's door (a level, or the 瑜伽館) and goes in there.
  const way = createWayOut({ leave: by => inLevel() && (dispatch({ type: 'map', by }), true) }), toMap = by => { const goes = way.toMap(by); if (goes) sent(); return goes; };
  function viaMap(id) {
    if (state.phase === 'map') return walkTo(id);
    way.ask(id); dispatch({ type: 'map', by: 'to-another-level' }); return true;
  }
  const hallId = () => order.find(l => l.kind === 'hall')?.id;
  function walkTo(id) {
    if (way.out) return way.ask(id);
    const its = !id.chapter && mapOf(order, order.find(l => l.id === id)?.chapter); if (its && its !== chapter && state.phase === 'map') { chapter = its; drawMap(); render(); } // on another map (issue 1069): that map, then her walk
    if (fresh && town) { fresh = false; atDoor = nearDoor(); } // sent off before a frame was drawn: the door she came out of is the used one from now
    const place = id.chapter ? town?.door : town?.gates.find(g => g.id === id);
    if (!place || !playMode.goTo(standAt(place))) return false; if (place === atDoor) atDoor = null; // already at its door (issue 1362, 「不能再進去鐵塔」 after coming out): in again
    if (!id.chapter && LEVELS.find(l => l.id === id)?.kind !== 'hall') {
      const level = LEVELS.find(l => l.id === id);
      prefetch.start(level);
      // The level's code too (only imported, not run): its modules from the CDN were 18 s on a
      // phone on 4G when they started at the door, behind the files.
      VENUES[level.venue]?.().catch(() => {}); if (level.show) SHOWS[level.show]?.().catch(() => {});
    }
    return true;
  }
  // The venue and show of a level, loaded and built ahead while she walks to its door (level-venue.js).
  const loader = createVenueLoader({ people: THREE => wardrobe.people(THREE), scene, camera, renderer, picture, quality, prefetch, unseen: venue => (venue.overTown == null ? playMode.world : null), mark: name => mark(name), ...(code ? { code } : {}) });
  // At the door, open, and the files are still coming.
  let waiting = false, slow = 0;   // slow: how many times the files did not come
  const nearDoor = () => { /* the door she stands at, or null */ const me = playMode.state; return [...town.gates, ...(town.door ? [town.door] : [])].find(p => Math.hypot(me.x - standAt(p).x, me.z - standAt(p).z) < TOWN.reach) || null; };
  // Each frame on the map: she stands at a door → in (or, closed, she says so once).
  function doors() {
    if (state.phase !== 'map' || way.out || !playMode.active() || !town) return;
    const near = nearDoor();
    if (fresh) { fresh = false; atDoor = near; return; }
    if (near === atDoor) return;
    atDoor = near;
    if (!near) return;
    if (!near.open) { say(near.id ? `第 ${near.number} 關還沒開，先完成前一關。` : '下一章還沒開。'); return; }
    if (near.id) dispatch({ type: 'go', id: near.id });
    else { chapter = near.chapter; drawMap(); playMode.place(0, 0); mapView(Math.PI); render(); } // a new map: she comes onto it at its mat (issue 1069)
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
  const curtain = createCurtain({ element: el(document, 'level-fade'), onLift: () => { if (enterTimes?.shown == null) mark('shown'); }, firstPicture: () => {
    if (!player.playing) return; player.frame(); // 暫停 was pressed before it: the show stands still there (it ran on by itself, with its music)
    if (pausedAt != null) { pausedShow = player.pause() || pausedShow; try { picture.draw(scene, camera); } catch {} }
  } }), fadeTo = dark => curtain.fadeTo(dark), lift = () => { opening = false; curtain.lift(); };

  function leaveVenue() {
    player.stop(); player.until = 0; game.stop(); live.stop(); doorway.cancel(); // left while the door opened: the camera is the town's again
    if (venue) { scene.remove(venue.group); venue.dispose?.(); ledger?.release('venue'); room.left(); }
    behind.leave(); photo.leave(); overlook.leave(); venue = null; show = null;
  }

  function dispatch(event) {
    if (state.phase === 'show' && ['show-done', 'skip', 'game-lesson'].includes(event.type)) onRuntime('show', { phase: `end-${event.type}`, code: `${player.time ?? '-'}s:${event.by || '?'}` }); // who ended a show, when (夜市格鬥 ended at ~16 of 30 s on the web, no reason logged)
    if (state.phase !== 'map' && event.type === 'go') return viaMap(event.id); // from inside a level, another level (or 下一關) is reached through the map
    if (state.phase === 'result' && event.type === 'next') { const next = after(level()); if (next) return viaMap(next.id); }
    // 第 1 關 is the yoga hall: at its door she goes back in (play mode off), not a level.
    // There its whole course (基本課程一) starts from the beginning by itself (issue 210: no 「繼續」 to press).
    if (event.type === 'go' && LEVELS.find(l => l.id === event.id)?.kind === 'hall') { if (playMode.active()) { mode(false); const taught = levelCourse(event.id, { order }); course.use({ id: `level:${event.id}`, from: taught.id, name: `瑜伽館・${taught.name}`, lessons: taught.lessons, done: () => (tour.on ? '第 1 關完成，接著去下一關。' : null) /* the Tour walks on by itself */ }); course.start(); } return true; } // its whole course from the start (level-course.js)
    const before = state;
    state = reduceLevel(state, event, { order, isOpenAt: open });
    if (state === before) return false;
    // Issue 625 (「按不到關卡、會移動」: back on the map 1.2 s into a show, and nothing said who asked): who moved it.
    onRuntime('level', { phase: state.phase, code: state.level || 'map', ...(event.by ? { source: event.by } : {}) });
    // Skipped, finished or left, a show's lines are over with it, and then its 暫停 (report 699): what the pause had kept was said again in the town.
    if (before.phase === 'result' || before.phase === 'show' && state.phase !== 'show') voice.over?.(); if (state.phase !== 'show' || event.type === 'replay') pause?.release(SHOW_PAUSE); // seen again it begins, it does not stand
    run(before);
    return true;
  }

  // What each step does when it starts.
  async function run(before) {
    if (before.phase === 'show' && state.phase === 'to-mat') showSaid.over(); const my = ++token, here = level(); waiting = false; slow = 0; // the door she left was slow, not this one
    render();
    onPhase(state.phase, here);
    if (state.phase !== 'map') way.end();
    if (['to-mat', 'lesson', 'choose', 'result'].includes(state.phase)) lift(); // 跳過 while the show was still getting ready
    if (state.phase === 'map') {
      if (before.phase !== 'map' || way.out) { // way.out: one cut off in its dark by a newer step is ended by this one
        const from = way.begin(before.phase !== 'map' ? before.level : undefined); await fadeTo(true); if (my !== token) return;
        leaveVenue(); course.leave();
        chapter = mapOf(order, order.find(l => l.id === from)?.chapter) || chapter; mode(true); playMode.setWorld(true); drawMap(); // out on its own map (issue 1069)
        // Out of a level: she comes out of its building's door onto the street in front of it,
        // facing out of the door, east or west (issues 1282, 1285) (the person, 2026-12-11: 「出gate 居然回到地圖原點，應該是離開
        // building , 回到當初的入口」). The street's middle, not the door's ring: a building facing
        // north would hide her at its door from the camera.
        const door = from && town?.gates.find(g => g.id === from);
        const facing = door ? door.spot.heading : null; if (door) { const at = doorFront(door.spot); playMode.place(at.x, at.z, facing); }
        mapView(facing, { wide: true });
        await fadeTo(false); if (my !== token) return;
        const id = way.end(); render(); /* the top button is the town's now (full tests 0.20.9/0.20.13: 回地圖 stayed) */ if (id && !walkTo(id)) dispatch({ type: 'go', id });
      }
      return;
    }
    if (state.phase === 'enter') {
      enterTimes = { level: here.id, t0: performance.now() };
      loading.done = loading.total = 0; waiting = false; slow = 0;
      // From the map: the building's door opens while the venue loads, builds and warms up
      // (the screen shows the town and the door the whole time); then a short fade.
      const hinge = before.phase === 'map' && playMode.active() && !tour.mv ? gates.door(here.id) : null, dark = hinge ? null : fadeTo(true);
      // The camera anew, with nothing of how the person had turned it in the town (issue 847: 「進門時就要重設相機」).
      if (hinge) playMode.aim?.('street', { now: true });
      const door = hinge && doorway.open(hinge, standAt(town?.gates.find(g => g.id === here.id)));
      const ready = loader.arrive(here, { warm: Boolean(hinge), room: hinge ? room.atDoor(door, here, () => my === token) : room.inTheDark(dark, here, () => my === token), still: () => my === token, slow: n => { if (my !== token) return; slow = n; waiting = true; render(); onRuntime('level', { phase: 'waiting-network', code: here.id }); } });
      const drop = () => { ready.then(got => got.venue.dispose?.(), () => {}); }; /* she left before it was here: freed when it comes */ if (hinge) {
        const settled = ready.then(() => {}, () => {});
        // The door is open and the files are still coming (a slow phone network): say so, with how
        // many have come and 回地圖, instead of a still picture (the person: 「到这里就卡住了」).
        if (await Promise.race([settled.then(() => false), door.done.then(() => true)])) {
          if (my !== token) return drop();
          waiting = true; render(); mark('door-open-waiting');
          await settled;
          if (my !== token) return drop();
          waiting = false; render();
        }
        door.workDone(); mark('ready');
        await door.done; if (my !== token) return drop();
        mark('opened');
      } else if (tour.mv) { waiting = true; render(); } // how far it is, on the dark: there is no door to look at
      await (dark || fadeTo(true)); if (my !== token) return drop();
      mark('faded');
      leaveVenue();
      try {
        const got = await ready;
        if (my !== token) { got.venue.dispose?.(); return; }
        venue = got.venue; show = got.show; waiting = false;
        mark('built');
        // 顯示卡的帳 (devices/gpu): this venue's pictures are written down. Over what the device may hold, the venues
        // after this one come with their phone-size pictures (show-kit/small.js): the gate acts on the next load,
        // it never takes a venue away that is already built.
        if (ledger && !ledger.reserve('venue', venueBytes(venue.group)) && !small.on) { small.on = true; onRuntime('gpu-gate', { phase: 'small-pictures', code: here.id }); }
      } catch (error) {
        if (my !== token) return; /* she has left: nothing of this entry goes on */ onRuntime('level-error', { code: error?.why || 'build' });
        try { onFailure('levels', 'ENTER_FAILED', { stage: here.id, error }); } catch {}
        // Issue 627: the page will not load this level's files again (iOS 27); start it again and come back here.
        if (error?.why === 'remembered' && code?.mayRestart) { say('程式要重新整理一下，馬上帶你回來。'); await wait(1200); if (my !== token) return; code.restart({ level: here.id }); return; }
        await fadeTo(false); if (my === token) dispatch({ type: 'map', by: 'enter-failed' });
        return;
      }
      if (my !== token) { leaveVenue(); return; }
      scene.add(venue.group); behind.enter(venue);
      // The venue's lesson spot (mat) is the world's origin, where the course and the practice camera are.
      const spot = venue.mat || { x: 0, z: 0 }; venue.group.position.set(-spot.x, 0, -spot.z);
      // The coach starts at the venue's centre: play mode again, without the open map.
      room.inside(venue); mode(false); mode(true); behind.show(); // the town goes first (level-room.js)
      // A new place, a new camera (issue 206: 「離開一個場域，相機位置要重設」): close in front of
      // her at the venue's centre, not where the door left it in the town. A show takes it from here;
      // after the show the glide to the mat ends here too.
      playMode.aim?.('close', { now: true, open: behind.clear });
      progress = { ...progress, last: here.id }; progress = saveProgress(progress, storage);
      mark('placed');
      // Draw the venue once while the screen is still dark: its first frame (shaders, textures)
      // is the slow one, and the fade-in after it then runs smoothly.
      try { picture.draw(scene, camera); } catch {}
      mark('compiled');
      dispatch({ type: 'entered' });
      return;
    }
    if (state.phase === 'show') {
      mark('show');
      // The last show's end time must not end this one: left for the map in the middle of a show,
      // it was still set (and long past) when the next level's show began, and while that show was
      // still loading its music the frame loop saw "the show is over" and went to the lesson
      // (issue 575: 「表演突然不見，直接瑜伽」).
      player.until = 0;
      // Back from the lesson in the middle of a show that asks, or once more from its end: the place as it was at first.
      if (before.phase === 'lesson' || before.phase === 'result') {
        opening = true; render(); await fadeTo(true); if (my !== token) return;
        course.leave(); mode(false); mode(true); playMode.setWorld(false); behind.show();
        const spot = venue.mat || { x: 0, z: 0 }; venue.group.position.set(-spot.x, 0, -spot.z);
      }
      if (player.stage && before.phase === 'show') { startGame(here); return; } // 再玩一次: she is on stage already
      if (show.interactive && await player.start(() => my === token)) { if (my === token) { lift(); startGame(here, { tour: () => tour.on && !tour.mv }); mark('playing'); requestAnimationFrame(() => requestAnimationFrame(() => { mark('drawn'); reportEnter(); })); } return; }
      if (show.build && !show.interactive && await player.start(() => my === token)) { if (my !== token) return; lift(); mark('playing'); requestAnimationFrame(() => requestAnimationFrame(() => { mark('drawn'); reportEnter(); })); return; }
      // A dance show (or a ported one that could not start): the coach's own dance.
      if (my !== token) return; lift();
      playMode.run([{ name: 'dance', arguments: { style: show.dance || 'happy', seconds: show.seconds || 10 } }]);
      player.until = performance.now() + (show.seconds || 10) * 1000;
      return;
    }
    if (state.phase === 'to-mat') {
      // Where the show leaves her becomes the mat (the person, 2026-12-11: 「表演完的地方就要剛好有
      // 瑜伽墊，就立刻做起瑜伽，要很自然的從表演轉換成瑜伽」): the venue moves so that spot is the
      // origin, the camera glides from the show's last shot to the practice view, she turns to face
      // it and the mat opens under her feet.
      dissolve.hold(); const last = player.leave();
      mode(false); behind.show({ lesson: true });
      player.settleAt(last); aroundHer(); dissolve.fade(); // in this very frame: for one, the lesson had the show's evening sky, and no town under the tower (issue 2253)
      // One whole course a level, in the courses' order (level-course.js).
      const taught = levelCourse(here.id, { order });
      course.use({ id: `level:${here.id}`, from: taught?.id, name: taught ? `${here.name}・${taught.name}` : here.name, lessons: taught?.lessons || [] });
      samples = [];
      dispatch({ type: 'at-mat' });
      return;
    }
    if (state.phase === 'choose') { playMode.aim?.('row', { now: true }); wardrobe.enter(); render(); mark('drawn'); reportEnter(); return; }
    if (state.phase === 'lesson') { course.start(); return; }
    if (state.phase === 'result') {
      if (before.phase === 'show') { player.leave(); mode(false); } // a play with its lesson in the middle ends here
      const avg = (key, of = samples) => { const v = of.map(s => s?.[key]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const scores = { inFrame: avg('inFrame'), match: avg('match', samples.filter(s => s?.inFrame > 0)) /* nobody in the picture: 在鏡頭 says so */ };
      // The menu's Tour walks every level: it does not count as the person's own (their progress stays as it was).
      const first = !progress.done[here.id]; if (!tour.on) { progress = saveProgress(recordDone(progress, here.id, scores), storage); }
      chapter = currentChapter(order, progress.done);
      mode(true); playMode.setWorld(false); behind.show();
      playMode.aim?.('close', { now: true, open: behind.clear });
      playMode.run([{ name: 'jump', arguments: { times: 2 } }]);
      render(scores);
      const next = after(here);
      const how = voice.hears?.() === false ? '按' : '說'; doneLine = sayInTurn(tour.on ? `第 ${here.number} 關完成了！` : `第 ${here.number} 關完成了！${(first || !next) && order.every(l => !isLesson(l) || progress.done[l.id]) /* whichever level was the last one missing */ ? '全部的關卡都完成了。' : next ? `可以${how}「下一關」去${next.name}，或${how}「回地圖」。` : `這是最後一關，可以${how}「回地圖」去選別關。`}`, { keep: 12000 }); // after the lesson's last words, said in this same moment
    }
  }

  let pausedAt = null, pausedShow = false; // pause.js holds everything still
  // Each frame (from app.js): the show's end, the lesson's end and its scores.
  // Downloading (n / m files), then building (all files here, the phone busy making the venue).
  const loadingText = () => {
    const secs = enterTimes ? Math.round((performance.now() - enterTimes.t0) / 1000) : 0;
    const pre = prefetch.state();
    // The network is too slow or gone: she waits at the door, and goes in by herself when the files are here.
    const code = loader.entering?.code, waits = slow || (secs >= 15 && code?.venue && code?.show);
    if (waits && !loading.total && !(pre?.done && pre.total)) return `網路很慢，還在下載${pre?.got ? `：${(pre.got / 1e6).toFixed(1)}${pre.total ? ` / ${(pre.total / 1e6).toFixed(1)}` : ''} MB` : '…'}（${secs} 秒）\n下載完會自動進去；不想等可以按右上回地圖。`;
    if (!loading.total && pre && !pre.done) return `下載場地中… ${(pre.got / 1e6).toFixed(1)} / ${pre.total ? (pre.total / 1e6).toFixed(1) : '…'} MB（${secs} 秒）`;
    if (!loading.total) {
      // Still loading code: which part, and with 開發者選項 on the last script file that arrived (a file's name says nothing to who waits at the door).
      const c = loader.entering?.code, last = el(document, 'developer-toggle')?.checked && (globalThis.performance?.getEntriesByType?.('resource') || []).filter(e => /\.m?js(\?|$)/.test(e.name)).pop();
      const name = last ? last.name.split('?')[0].split('/').slice(-2).join('/') : '';
      return `載入程式中… 場地${c?.venue ? '✓' : '…'} 表演${c?.show ? '✓' : '…'}（${secs} 秒）${name ? `\n最後到的：${name}` : ''}`;
    }
    return loading.done < loading.total ? `下載場地中… ${loading.done} / ${loading.total}（${secs} 秒）` : `蓋場地中…（${secs} 秒）`;
  };
  function update() {
    doorway.step(); player.step(); if (pausedAt == null && state.phase === 'show') { cur().step(); }
    if (!player.playing) overview(); clearPicture(state.phase);
    downloadAhead();
    ui.update();
    if (Boolean(sound?.blocked) !== soundBlocked) { soundBlocked = !soundBlocked; render(); }
    doors();
    aroundHer();
    photo.step(player.playing && player.held == null ? { show, time: player.time } : {});
    // The show is over, but she may still be saying its last line (a phone speaks slower than the show's clock):
    // the screen waits for the sentence to end, then one breath more, before it changes to the lesson (issue 420,
    // the person: 「一句話沒講完整，就切畫面，很趕，要停一下」). Never longer than SHOW_END.wait after the end.
    if (pausedAt == null && state.phase === 'show' && player.until && performance.now() >= player.until) {
      const now = performance.now(), hold = showEndHold({ now, until: player.until, speaking: Boolean(speaking()), quietSince: showQuiet, looking: photo.open });
      showQuiet = hold.quietSince;
      if (hold.done) { showQuiet = null; dispatch({ type: 'show-done', by: 'clock' }); }
    } else showQuiet = null;
    if (state.phase === 'lesson') {
      if (course.playing() && course.holding?.() !== false) samples.push(getScores()); // like every movement's own result: the holds alone, not the ways in and out
      if (!course.complete()) lastWords.reset(); else if (!(game.on && game.view?.acting) /* a show that asks waits for the lesson */ || lastWords.done(Boolean(speaking()))) dispatch({ type: 'lesson-done' });
    }
  }

  // What the two bars show of a level (level-panel.js): it draws, this file says where the level is.
  const ui = createLevelPanel({
    document,
    look: () => ({
      phase: state.phase, here: level(), inLevel: inLevel() || way.out, playMode: playMode.active(), waiting,
      get loadingText() { return loadingText(); },
      chapterName: order.find(l => l.chapter === chapter)?.chapterName, mv: tour.mv && inLevel(),
      get gates() { return chapterMap(order, chapter, progress.done, { all: ALL_OPEN }).gates; },
      hasNext: Boolean(after(level())), waitsForTap: player.waitsForTap, soundBlocked: Boolean(sound?.blocked), canPause: Boolean(pause), showPaused: Boolean(pause?.reasons.includes(SHOW_PAUSE)),
      game: named(cur().view) /* both kinds of game (show-kit/name.js) */, wardrobe: state.phase === 'choose' ? wardrobe.view : null, taught: Boolean(state.taught) || cur().taught, canReplay: Boolean(show?.interactive), ...(opening ? { game: null } : {}) /* the last question of the time before stood there meanwhile */, photo: photo.view, course: tour.now,
    }),
    act: { write: text => (state.phase === 'show' && cur().heard ? cur().heard(text) : wardrobe.typed(text, said => showSaid('show_choose', { said }), said => { const way = parseLevelPhrase(said, order); return way && flow.command(way); })), photo: what => void photo.press(what), showPause: () => { if (state.phase !== 'show' || !pause) return; if (pause.reasons.includes(SHOW_PAUSE)) pause.release(SHOW_PAUSE); else pause.hold(SHOW_PAUSE); render(); }, top: () => { if (!toMap('top-button')) { playMode.setMode(!playMode.active()); playMode.tellOut?.(); } }, choose: i => { if (state.phase === 'choose') { void wardrobe.choose(i); return; } pause?.release(SHOW_PAUSE); cur().choose(i); }, hurry: () => { pause?.release(SHOW_PAUSE); cur().hurry(); }, dispatch: event => { if (['next', 'again', 'replay'].includes(event.type)) sent(); dispatch(event); }, walk: id => { sent(); outOfHall(); walkTo(id); }, begin: () => player.begin(), sound: () => { sound.resume(); render(); } },
  });
  let kept = null; function render(scores) { kept = state.phase === 'result' ? scores || kept : null; ui.render(kept || scores); } // drawn again (the photo's button), the result keeps its numbers

  // A tap on the 3D view while on the map: the gate under the finger.
  const what = (x, y) => { const hit = state.phase === 'map' && playMode.active() ? gates.hit(x, y, camera) : null; return hit?.level ? { kind: 'level', name: hit.level, open: hit.open } : hit?.chapter ? { kind: 'chapter', name: `${hit.chapter}`, open: hit.open } : null; };
  function tap(x, y) {
    if (state.phase === 'choose') { const id = venue?.hit?.(x, y, camera); if (!id) return false; void wardrobe.chooseById(id); return true; }
    if (state.phase !== 'map' || !playMode.active()) return false;
    const hit = gates.hit(x, y, camera);
    // What the tap reached (issue 625: taps on the town and nothing to say where they landed).
    onRuntime('tap', { phase: hit?.level ? 'level' : hit?.chapter ? 'chapter' : 'nothing', code: hit?.level || (hit?.chapter ? `chapter-${hit.chapter}` : `${x.toFixed(2)}:${y.toFixed(2)}`) });
    if (!hit) return playMode.tapStreet?.(x, y) || false; // the paving: she walks there (issue 1309)
    if (hit.level) { if (!hit.open) say('這一關還沒開，先完成前一關。'); else { sent(); walkTo(hit.level); playMode.tellOut?.(); } return true; }
    if (hit.chapter) { if (hit.open) sent(), walkTo({ chapter: hit.chapter }), playMode.tellOut?.(); return true; }
    return false;
  }

  drawMap(); render();
  // While a door opens, a show plays or the camera glides to the mat, those move the camera.
  playMode.setHold?.(() => Boolean(doorway.opening || state.phase === 'enter' || player.busy)); // 'enter': also while the picture goes dark after the door
  // 進入瑜伽館 (button, voice): she goes out to the map if she is in a level, walks to the 瑜伽館's
  // door and goes in there; already at that door, straight in. Not when a level switches play mode itself.
  playMode.setLeave?.(on => { // on: by hand in a level's lesson (「離開」, 「打開娛樂模式」, 回地圖 pressed again while the screen darkens): out of that level, by its door
    if (driving) return null; if (on) return toMap('play-mode') ? '好，回到關卡地圖。' : (sent(), null);
    const id = hallId(), hall = town?.gates.find(g => g.id === id);
    if (state.phase === 'map' && !playMode.active() && !way.out) return null; /* she is there */ sent(); if (!hall) return null;
    if (state.phase === 'map' && !way.out) { const me = playMode.state; if (Math.hypot(me.x - standAt(hall).x, me.z - standAt(hall).z) < TOWN.reach) return null; }
    return viaMap(id) ? '好，走回瑜伽館。' : null;
  }); playMode.setBefore?.(() => player.dropGlide()); playMode.setSent?.(() => { if (state.phase === 'map') sent(); }); // in the town, to a place that is no level: the paving, a kitten, a taxi, 「往前走」
  const showSaid = createShowSaid({ phase: () => state.phase, taught: () => Boolean(state.taught) || cur().taught, player, photo, game: cur, pause, dispatch: event => dispatch(event), render: () => render(), wardrobe });
  const flow = {
    // A level tool or phrase (coach-tools.js): what the coach says back, or null when it does not
    // apply now (then the phrase means something else, e.g. 「再一次」 in the lesson repeats the movement).
    command(step, by = 'voice') {
      const at = state.phase, inLevel = at !== 'map';
      const firstOpen = () => order.find((l, i) => isLesson(l) && open(i) && !progress.done[l.id]) || order.find((l, i) => isLesson(l) && open(i));
      const goTo = level => {
        if (!level) return null;
        if (!open(order.indexOf(level))) return `第 ${level.number} 關還沒開，先完成第 ${level.number - 1} 關。`;
        sent(by);
        // In a level: out to the map first, then she walks to the building's door.
        if (inLevel) { viaMap(level.id); return `好，先回地圖，再走去第 ${level.number} 關：${level.name}。`; }
        outOfHall();
        if (!walkTo(level.id)) { dispatch({ type: 'go', id: level.id }); return `好，去第 ${level.number} 關：${level.name}。`; }
        return `好，走去第 ${level.number} 關：${level.name}。`;
      };
      switch (step.name) {
        case 'go_level': { const level = step.arguments.id ? order.find(l => l.id === step.arguments.id) : order[step.arguments.number - 1]; return level ? goTo(level) : `沒有第 ${step.arguments.number} 關，現在有 ${order.length} 關。`; }
        case 'next_level':
          if (at === 'result') { const next = after(level()); if (!next) return '這是最後一關了，可以說「回地圖」。'; sent(by); dispatch({ type: 'next' }); return `好，先回地圖，再走去第 ${next.number} 關：${next.name}。`; }
          if (!inLevel || at === 'choose') return goTo(at === 'choose' && after(level()) || justDone(progress, order, after) || firstOpen()); // a room is no level to finish
          return null;
        case 'back_to_map':
          if (toMap(`command:${by}`)) return '好，回到關卡地圖。';
          // From the yoga hall it is the button's way out: out of its door, with the view over the town (said, the camera stayed where the lesson had it).
          if (!playMode.active()) { playMode.setMode(true); render(); return playMode.active() ? '好，回到關卡地圖。' : null; }
          return flow.stopTour() ? '好，留在關卡地圖。' : '已經在關卡地圖了。'; // the Tour had her on her way to a door
        case 'again_level':
          if (at !== 'result' && !(at === 'show' && cur().view?.ended)) return null; // a story's ending has 再玩一次
          sent(by); dispatch({ type: show?.interactive || at === 'show' ? 'replay' : 'again' }); return '好，這一關再做一次。';
        default: return showSaid(step.name, step.arguments);
      }
    },
    showNeedsTap,
    // Whether the show on screen waits for 點一下開始表演 (issue 337).
    get showWaitsForTap() { return player.waitsForTap; },
    // The apps' self-tests (one check for every platform): level 1 from the map to its lesson and back.
    // showMs: how long the show may take to start (a phone: 60 s; the release test's Chrome draws
    // with the CPU, where entering a level takes up to 90 s).
    async selfTest({ showMs = 60000 } = {}) {
      const started = performance.now(), wait = async (phase, ms) => { const end = performance.now() + ms; while (state.phase !== phase && performance.now() < end) await new Promise(r => setTimeout(r, 100)); return state.phase === phase; };
      const first = order.find(isLesson), out = { level: first?.id, steps: [] }, step = (name, ok, detail) => out.steps.push({ name, ok, ...(detail ? { detail } : {}) });
      if (state.phase !== 'map') { dispatch({ type: 'map' }); await wait('map', 5000); }
      outOfHall();
      this.command({ name: 'go_level', arguments: { number: first.number } });
      const showOk = await wait('show', showMs); step('show starts', showOk, state.phase);
      // The show starts once its music is decoded (at most 4 s after it is built): wait for it.
      for (const end = performance.now() + showMs; showOk && !player.playing && performance.now() < end;) await new Promise(r => setTimeout(r, 100)); for (const end = performance.now() + 10000; player.playing && !Number.isFinite(enterTimes?.shown) && performance.now() < end;) await new Promise(r => setTimeout(r, 100)); // as long as it may take to start, then its fade-in (8 s was too short on the CPU renderer)
      step('the show drives the coach (rig)', showOk && player.playing, show?.build ? 'ported show' : 'dance show');
      // How long the screen is dark or fading at the door (measured, not judged): known when the show is on.
      step('entering takes', Number.isFinite(enterTimes?.shown), enterSummary(enterTimes) || 'not measured');
      // Issue 609 (「表演沒有音樂」 on the iPhone): measured on the device itself, two seconds into the show: the audio
      // clock runs, and where an open microphone would silence the music the microphone has been let go.
      if (showOk && player.playing && selfProbe) { await new Promise(r => setTimeout(r, 2000)); let seen = null; try { seen = selfProbe(); } catch (error) { seen = { ok: false, error: String(error?.message || error) }; } step('issue 609: the show has its sound (audio clock running, microphone let go where it silences music)', Boolean(seen?.ok), seen); }
      // Issue 332 (「表演也要可以改變相機角度」): a finger drag turns the show's camera, held at one second of it.
      if (showOk && player.playing && picture?.canvas) {
        const el = picture.canvas, held = player.held, frames = n => new Promise(r => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
        this.holdShow(player.time); const putBack = stageCamera.person.aside(); await frames(3); // its own drag, theirs back after
        const before = camera.position.clone(), p = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 400, bubbles: true }));
        p('pointerdown', 100); for (let x = 120; x <= 220; x += 20) p('pointermove', x); p('pointerup', 220);
        // Up to a second for the camera to get there: three frames were too few on a busy phone (issue 429: turn
        // recorded, camera not yet moved).
        for (let n = 0; n < 60 && camera.position.distanceTo(before) <= .2; n++) await frames(1);
        const adj = player.adjust, moved = +camera.position.distanceTo(before).toFixed(2);
        step('issue 332: a drag turns the show camera', Boolean(adj && Math.abs(adj.turnDeg) > 10 && moved > .2), { adjust: adj, moved });
        putBack(); if (held == null) this.holdShow(null);
      }
      dispatch({ type: 'skip', by: 'self-test' });
      const lessonOk = await wait('lesson', 8000); step('lesson starts', lessonOk && course.playing(), state.phase);
      dispatch({ type: 'map' });
      step('back to the map', await wait('map', 8000), state.phase);
      out.ok = out.steps.every(s => s.ok); out.ms = Math.round(performance.now() - started);
      return out;
    },
    dispatch, update, tap, what, render,
    // Each animation frame while a show plays (app.js calls it instead of the course or play pose).
    frame: () => player.frame(),
    drivesCoach: () => player.playing, clearPicture: () => clearPicture(state.phase),
    // The show has the camera: while it plays, and while the camera glides from its last shot to the mat.
    get turnLeft() { return player.turnLeft; }, arrive: left => player.arrive(left), arriveOff: () => player.arriveOff(), holdsCamera: () => player.busy, endGlide: () => player.endGlide(), // the person touched the camera: the glide to the mat is done
    scene: () => `${{ 'to-mat': 'lesson', result: 'lesson' }[state.phase] || state.phase}:${state.level || ''}`, fingersForGame: () => live.steers && state.phase === 'show', // only a steering live game takes finger drag (數字門); non-steering live shows (夜總會 / MV) keep full camera controls
    // The lesson's camera in a level: how far back it may go there (place-behind.js).
    // Checks: where the coach's head and feet are on the screen now, during a show.
    showProbe: () => player.probe(),
    // Everything is paused (pause.js, issue 578): a show stands still where it is, its music too; a dance show's
    // end and whatever else waits on the clock here move on by the time it stood still.
    pause() { if (pausedAt != null) return; pausedAt = performance.now(); pausedShow = this.pauseShow(); },
    resume() {
      if (pausedAt == null) return;
      const stood = performance.now() - pausedAt; pausedAt = null;
      if (pausedShow) this.resumeShow(); else if (!player.playing && Number.isFinite(player.until) && player.until) player.until += stood; // her own dance (a show begun just now by its tap has its whole time)
      pausedShow = false;
    },
    get paused() { return pausedAt != null; },
    pauseShow() { return state.phase === 'show' && player.pause(); },
    resumeShow() { return player.resume(); },
    // Where the show is now, in seconds (null outside a show): the checks.
    get showTime() { return player.time; }, get fromEyes() { return player.fromEyes; }, walkTo: (x, y) => (state.phase === 'show' ? player.walkTo(x, y) : null), // issue 1298 (flow/show-walk.js)
    // Tests and checks: the show that asks, if one is on (view, choose, hurry).
    get game() { return cur().on ? cur() : null; },
    get stage() { return player.stage; },
    // Tests and checks: hold the show at s seconds (null lets it run on).
    holdShow(s) { return player.hold(s); },
    // Play mode turned on or off by hand (button, voice): the panel follows; leaving play mode inside a level ends it.
    // Returns true for the person's own switch, false when a level switched it (app.js: the hall's
    // lesson starts by itself only after the person's).
    playModeChanged(on) {
      if (driving) return false;
      // The person left play mode in a level, or turned it on during the lesson: the level ends.
      if (state.phase !== 'map' && (!on || state.phase === 'lesson')) {
        token++; way.end(); voice.over?.(); pause?.release(SHOW_PAUSE); player.until = 0; leaveVenue(); course.leave(); state = initialLevelState(); curtain.open();
        onRuntime('level', { phase: 'map', code: 'left' }); onPhase('map', null);
        if (on) { playMode.setWorld(true); drawMap(); } else scene.background = practiceBackground;
      }
      else if (on && state.phase === 'map') atHallDoor();
      render();
      return true;
    },
    comingLines: () => (state.phase === 'show' ? player.coming : []), doors: () => (town?.gates || []).map(({ id, spot }) => ({ id, spot })), inLevel: () => state.phase !== 'map', leaving: () => way.out, stockNext,
    /** In the Cosplay 館, where one changes: the coach, and Luna her clothes (issue 811). */
    changing: kind => state.phase === 'choose' && (!kind || level()?.kind === kind), redraw: () => { live.redraw?.(); render(); }, grown: () => { order = levelOrder(LEVELS, CHAPTERS); if (state.phase === 'map') drawMap(); render(); }, tellChanging: text => wardrobe.tell(text), // grown: one of her own came in (issue 1104)
    /** Where she is on the map (in a level: in the street before its door), or null in the yoga room; and putting her there (issue 787). */
    whereOnMap() {
      const gate = state.phase !== 'map' && town?.gates.find(g => g.id === state.level); if (gate && gate.kind !== 'hall') return { ...doorFront(gate.spot), heading: gate.spot.heading, facing: gate.spot.heading }; // the street's middle, as when she walks out: at a door that faces north the house hides her
      if (state.phase !== 'map' || !playMode.active()) return null; const { x, z, heading } = playMode.state; return { x, z, heading, ...playMode.view };
    },
    standOnMap(at) { if (state.phase !== 'map' || (playMode.active() && playMode.state?.busy) /* sent somewhere while she was loading: put back where she stood, she forgot the way and never went (issue 3124) */) return false; if (!playMode.active()) playMode.setMode(true); playMode.place(at.x, at.z, at.heading); atDoor = null; fresh = true; mapView(at.facing ?? at.heading, { wide: at.wide }); render(); return true; },
    tour: options => tour.walk(options), yoga: options => tour.yoga(options), mv: options => tour.playMv(options), offered() { return (flow.asks()?.options || []).map(o => sayable(o.text)); }, /* what is asked on the screen, and an answer to it as a press */ asks: () => (state.phase === 'choose' ? wardrobe.view : state.phase === 'show' ? cur().view : null), answer: index => (state.phase === 'choose' ? (void wardrobe.choose(index, true), true) : (pause?.release(SHOW_PAUSE), cur().choose(index))), tourWait: on => (on ? tour.wait() : tour.goOn()), stopTour() { const mv = tour.mv; if (!tour.stop()) return false; if (mv && toMap('mv')) return true; /* the MV is the place itself: stopped, she is out of it */ if (way.out) way.ask(null); else if (state.phase === 'map') playMode.run([{ name: 'stop' }]); return true; } /* the menu's 停止, 回地圖: her walk to a door for it ends there too */, get tourRunning() { return tour.on; }, get mode() { return tour.mode; },
    get enterTimes() { return enterTimes && { ...enterTimes, t0: undefined }; },
    get state() { return { ...state, chapter, showSeconds: player.playing || state.phase === 'show' ? show?.seconds ?? null : null, done: Object.keys(progress.done), levels: order.map(l => ({ id: l.id, number: l.number, name: l.name, chapter: l.chapter })) }; },
  };
  return flow;
}
