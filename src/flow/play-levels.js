// 娛樂模式的關卡 (docs/PLAY_LEVELS.md): the gates on the map, and one level's steps:
// enter (fade into the venue) → show → to the mat → lesson (the normal course engine with the
// level's lessons) → result → map. The steps are a pure reducer (play-levels-state.js); this
// file does what each step needs. Venues and shows are loaded only on entering a level.
import * as THREE from 'three';
import { LEVELS, VENUES, SHOWS } from '../levels/index.js?v=0.17.99';
import { CHAPTERS } from '../levels/chapters.js?v=0.17.99';
import { levelOrder, isOpen, currentChapter, chapterMap, routeTo, TOWN } from '../coach/roam/level-layout.js?v=0.17.99';
import { loadProgress, saveProgress, recordDone } from './level-progress.js?v=0.17.99';
import { initialLevelState, reduceLevel } from './play-levels-state.js?v=0.17.99';
import { createGates } from './level-gates.js?v=0.17.99';
import { loading } from '../show-kit/loading.js?v=0.17.99';
import { small, isPhone } from '../show-kit/small.js?v=0.17.99';
import { register, forget } from '../show-kit/packed.js?v=0.17.99';
import { levelPrefetch } from './level-prefetch.js?v=0.17.99';
import { levelCourse } from './level-course.js?v=0.17.99';
import { createStageCamera } from '../devices/stage-camera/index.js?v=0.17.99';
import { el } from '../devices/display/dom.js?v=0.17.99';
import { createPicture } from '../devices/display/picture.js?v=0.17.99';
import { createMapView } from '../devices/stage-camera/map-view.js?v=0.17.99';
import { createShowPlayer, showNeedsTap, SHOW_END, showEndHold } from '../coach/show/player.js?v=0.17.99';
import { createVenueLoader } from './level-venue.js?v=0.17.99';
import { createDoor } from './level-door.js?v=0.17.99';
import { createLevelPanel } from './level-panel.js?v=0.17.99';
import { createRenovationGame } from './renovation-game.js?v=0.17.99';

// The show's own rules live with its player; the tests and app.js read them from here as before.
export { showNeedsTap, SHOW_END, showEndHold };

// Every level open from the start (the person's choice, docs/PLAY_LEVELS.md): false = one after another.
// Beta (the person, 2026-12-11: 「Beta 版本，每個gate 都可以直接去，不卡gate dependency」): all open.
export const ALL_OPEN = true;
const FADE_MS = 250;
// The reason the show's 暫停 button holds the one pause under (flow/pause.js; report 699: 「表演可以跳過也要可以暫停」).
export const SHOW_PAUSE = 'show-button';

export function setupLevels({ pause = null /* flow/pause.js: the one pause; the show's 暫停 button holds it (report 699) */, document, scene, practiceView = null, code = null /* devices/code: the app's code files (issue 627) */, onFailure = () => {}, selfProbe = null /* the self-test's look at the devices during a show (app.js) */, ledger = null, venueBytes = () => 0, renderer = null, picture = renderer ? createPicture(renderer) : null, sound = null, voice = { pause: () => false, resume() {} }, quality = () => 'normal', camera, controls, stageCamera = createStageCamera({ camera, controls }), getCoach = () => null, playMode, course, getScores = () => null, storage = globalThis.localStorage, onRuntime = () => {}, onPhase = () => {}, say = () => {}, sayInTurn = say, speaking = () => false }) {
  const order = levelOrder(LEVELS, CHAPTERS);
  let progress = loadProgress(storage), state = initialLevelState(), chapter = currentChapter(order, progress.done);
  let showQuiet = null;
  // The menu's Tour (the person, 2026-12-14: 「menu 里边有一个叫 demo 的…把每一个关都走一次，然后走完就可以结束」;
  // 2026-12-15: 「把demo 改成tour, tour 從第一關開始」).
  const tour = { on: false, run: 0 };
  let venue = null, venueSky = null, show = null, samples = [], token = 0, driving = false, soundBlocked = false;
  // Play mode switched by the level itself (not by the person): playModeChanged ignores these.
  // The practice background, so play mode never keeps a venue's sky as the one to go back to.
  const practiceBackground = scene.background;
  const mode = on => { if (on && !playMode.active()) scene.background = practiceBackground; driving = true; try { playMode.setMode(on); } finally { driving = false; } };
  const gates = createGates(); playMode.world.add(gates.group);
  const fade = el(document, 'level-fade');
  // The show of the level on screen (coach/show/player.js): it owns the coach and the camera while it plays.
  const player = createShowPlayer({ document, scene, camera, controls, practiceView, stageCamera, picture, sound, voice, getCoach, show: () => show, venue: () => venue, onRuntime, sayInTurn, changed: () => render() });
  // The door of the building she goes in by (level-door.js).
  const doorway = createDoor({ camera, controls, stageCamera: stageCamera.as('map') });
  // 破屋翻修's game state (renovation-game.js is its one owner): reset on entering its
  // interactive show, painted into the venue, its ending kept for the result bar.
  const renovation = createRenovationGame({ storage }); let gameEnding = null;
  const paintGame = () => venue?.renovate?.(renovation.view);
  const level = () => order.find(l => l.id === state.level) || null;
  const open = index => isOpen(order, progress.done, index, { all: ALL_OPEN });

  // The town on the map: a building per level; she goes in only when she stands at its door
  // (walked there by a tap, a button, 「第幾關」, or step by step by voice).
  let town = null, atDoor = null;
  // Where she stands at a door: on its middle line, clear of its porch (level-gates.js, issue 703); the street spot before the map is drawn.
  const standAt = place => (place ? gates.stand(place) ?? place.spot : undefined);
  // A fresh map counts the door she may still stand at as already used (back from a level that
  // was left while it loaded): she goes in again only after stepping away.
  let fresh = true;
  function drawMap() { town = chapterMap(order, chapter, progress.done, { all: ALL_OPEN }); gates.show(town); atDoor = null; fresh = true; }
  // The map's camera (devices/stage-camera/map-view.js): the street view behind her, the view over the town when
  // pinched far out, and the map's own limits of turning.
  const mapCam = createMapView({ stageCamera: stageCamera.as('map'), playMode, phase: () => state.phase, opening: () => doorway.opening, middle: new THREE.Vector3(0, 0, (TOWN.streets[0] + TOWN.streets.at(-1)) / 2) });
  const { overview, mapView, polarLimits, MAP_ZOOM_OUT, LEVEL_ZOOM_OUT } = mapCam;
  // She walks to the level's door (or the next chapter's); the door does the rest (update).
  // While she walks, the level's files come down (level-prefetch.js); nothing is built until the door.
  // A phone loads the phone-size pictures (show-kit/small.js), in the download ahead and the venue.
  small.on = isPhone(document.defaultView || globalThis);
  // On the website each venue / show comes as one pack (data-packs-url, packs/; the apps read their
  // own files one by one).
  const prefetch = levelPrefetch({ base: document.documentElement?.dataset?.showsUrl || './shows/', packs: document.documentElement?.dataset?.packsUrl || null, small: () => small.on, register, forget });
  // On the map the next two levels she has not done download ahead (the person, 2026-12-12:
  // 「進地圖就抓第一關，預抓兩關」), with their code; the one she walks to goes first.
  // The button at the top (level-panel.js owns it, issue 656): inside a level back to the map, else into or out of the town (act.top).
  // Every step of a level counts, the lesson too (there play mode is off: she teaches on the mat).
  const inLevel = () => state.phase !== 'map';
  let aheadKey = '';
  function downloadAhead() {
    if (!playMode.active() || state.phase !== 'map') return;
    const levels = order.filter(l => l.kind !== 'hall'), next = levels.filter(l => open(order.indexOf(l)) && !progress.done[l.id]);
    const two = [...next, ...levels.filter(l => !next.includes(l))].slice(0, 2), key = two.map(l => l.id).join(',');
    prefetch.keep(two);   // the packs of other levels are let go (issue 678)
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
    afterMap = id; dispatch({ type: 'map', by: 'to-another-level' }); return true;
  }
  const hallId = () => order.find(l => l.kind === 'hall')?.id;
  function walkTo(id) {
    const place = id.chapter ? town?.door : town?.gates.find(g => g.id === id);
    if (!place || !playMode.go(routeTo(playMode.state, standAt(place)))) return false;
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
  const loader = createVenueLoader({ scene, camera, renderer, picture, quality, prefetch, mark: name => mark(name), ...(code ? { code } : {}) });
  const take = (here, options) => loader.take(here, options);
  // At the door, open, and the files are still coming.
  let waiting = false;
  // Each frame on the map: she stands at a door → in (or, closed, she says so once).
  function doors() {
    if (state.phase !== 'map' || !playMode.active() || !town) return;
    const me = playMode.state, near = [...town.gates, ...(town.door ? [town.door] : [])].find(p => Math.hypot(me.x - standAt(p).x, me.z - standAt(p).z) < TOWN.reach) || null;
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
    player.stop(); player.until = 0;
    if (venue) { scene.remove(venue.group); venue.dispose?.(); ledger?.release('venue'); }
    if (sceneBefore) { scene.fog = sceneBefore.fog; scene.environment = sceneBefore.environment; scene.environmentIntensity = sceneBefore.environmentIntensity; sceneBefore = null; }
    venue = null; venueSky = null; show = null; gameEnding = null;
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
    // Issue 625 (「按不到關卡、會移動」: back on the map 1.2 s into a show, and nothing said who asked): who moved it.
    onRuntime('level', { phase: state.phase, code: state.level || 'map', ...(event.by ? { source: event.by } : {}) });
    // The show's 暫停 (report 699) ends with the show: skipped, finished or left, everything goes on.
    if (state.phase !== 'show') pause?.release(SHOW_PAUSE);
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
        if (door) playMode.place(standAt(door).x, door.spot.street, door.spot.heading);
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
        const door = doorway.open(hinge, standAt(town?.gates.find(g => g.id === here.id)));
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
        // 顯示卡的帳 (devices/gpu): this venue's pictures are written down. Over what the device may hold, the venues
        // after this one come with their phone-size pictures (show-kit/small.js): the gate acts on the next load,
        // it never takes a venue away that is already built.
        if (ledger && !ledger.reserve('venue', venueBytes(venue.group)) && !small.on) { small.on = true; onRuntime('gpu-gate', { phase: 'small-pictures', code: here.id }); }
      } catch (error) {
        onRuntime('level-error', { code: error?.why || 'build' });
        try { onFailure('levels', 'ENTER_FAILED', { stage: here.id, error }); } catch {}
        // Issue 627: the page will not load this level's files again (iOS 27); start it again and come back here.
        if (error?.why === 'remembered' && code?.mayRestart) { say('程式要重新整理一下，馬上帶你回來。'); await wait(1200); code.restart({ level: here.id }); return; }
        await fadeTo(false); dispatch({ type: 'map', by: 'enter-failed' }); return;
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
      player.until = 0;
      if (show.interactive && before.phase === 'lesson') { const { view } = renovation.yogaDone(); gameEnding = view.ending; course.leave(); mode(true); playMode.setWorld(false); paintGame(); if (view.mood?.line) sayInTurn(view.mood.line); sayInTurn(view.message); render(); }
      else if (show.interactive) { renovation.reset(); gameEnding = null; paintGame(); render(); if (tour.on) setTimeout(() => { if (my === token && state.phase === 'show') dispatch({ type: 'skip', by: 'tour' }); }, 4000); }
      if (show.build && await player.start(() => my === token)) { mark('playing'); requestAnimationFrame(() => requestAnimationFrame(() => { mark('drawn'); reportEnter(); })); return; }
      // A dance show (or a ported one that could not start): the coach's own dance.
      playMode.run([{ name: 'dance', arguments: { style: show.dance || 'happy', seconds: show.seconds || 10 } }]);
      player.until = performance.now() + (show.seconds || 10) * 1000;
      return;
    }
    if (state.phase === 'to-mat') {
      // Where the show leaves her becomes the mat (the person, 2026-12-11: 「表演完的地方就要剛好有
      // 瑜伽墊，就立刻做起瑜伽，要很自然的從表演轉換成瑜伽」): the venue moves so that spot is the
      // origin, the camera glides from the show's last shot to the practice view, she turns to face
      // it and the mat opens under her feet.
      const last = player.leave();
      mode(false); setBackground();
      player.settleAt(last);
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
      // The menu's Tour walks every level: it does not count as the person's own (their progress stays as it was).
      if (!tour.on) { progress = recordDone(progress, here.id, scores); saveProgress(progress, storage); }
      chapter = currentChapter(order, progress.done);
      mode(true); playMode.setWorld(false); setBackground();
      playMode.aim?.('close', { now: true });
      playMode.run([{ name: 'jump', arguments: { times: 2 } }]);
      render(scores);
      const next = order[order.indexOf(here) + 1];
      say(tour.on ? `第 ${here.number} 關完成了！` : `第 ${here.number} 關完成了！${next ? `可以說「下一關」去${next.name}，或說「回地圖」。` : '全部的關卡都完成了。'}`);
    }
  }

  let pausedAt = null, pausedShow = false; // pause.js holds everything still
  // Each frame (from app.js): the show's end, the lesson's end and its scores.
  // Downloading (n / m files), then building (all files here, the phone busy making the venue).
  const loadingText = () => {
    const secs = enterTimes ? Math.round((performance.now() - enterTimes.t0) / 1000) : 0;
    const pre = prefetch.state();
    if (!loading.total && pre && !pre.done) return `下載場地中… ${(pre.got / 1e6).toFixed(1)} / ${pre.total ? (pre.total / 1e6).toFixed(1) : '…'} MB（${secs} 秒）`;
    if (!loading.total) {
      // Still loading code: which part, and the last script file that arrived.
      const c = loader.entering?.code, last = (globalThis.performance?.getEntriesByType?.('resource') || []).filter(e => /\.m?js(\?|$)/.test(e.name)).pop();
      const name = last ? last.name.split('?')[0].split('/').slice(-2).join('/') : '';
      return `載入程式中… 場地${c?.venue ? '✓' : '…'} 表演${c?.show ? '✓' : '…'}（${secs} 秒）${name ? `\n最後到的：${name}` : ''}`;
    }
    return loading.done < loading.total ? `下載場地中… ${loading.done} / ${loading.total}（${secs} 秒）` : `蓋場地中…（${secs} 秒）`;
  };
  function update() {
    doorway.step(); player.step();
    if (controls && playMode.active() && !player.playing) { const most = state.phase === 'map' ? MAP_ZOOM_OUT : LEVEL_ZOOM_OUT; if (controls.maxDistance !== most) stageCamera.limits.maxDistance = most; overview(); }
    // Out of the town (the yoga hall): the practice room's own angles again.
    else if (controls && !playMode.active() && !player.playing && mapCam.known) polarLimits(false);
    downloadAhead();
    ui.update();
    if (Boolean(sound?.blocked) !== soundBlocked) { soundBlocked = !soundBlocked; render(); }
    doors();
    // The venue alive around the lesson too (crowd, boards), on its own clock.
    if (venue && !player.playing) { venue.update?.({ idle: performance.now() / 1000 }); if (venue.environment?.texture) scene.environmentIntensity = venue.environment.intensity; }
    // The show is over, but she may still be saying its last line (a phone speaks slower than the show's clock):
    // the screen waits for the sentence to end, then one breath more, before it changes to the lesson (issue 420,
    // the person: 「一句話沒講完整，就切畫面，很趕，要停一下」). Never longer than SHOW_END.wait after the end.
    if (pausedAt == null && state.phase === 'show' && player.until && performance.now() >= player.until) {
      const now = performance.now(), hold = showEndHold({ now, until: player.until, speaking: Boolean(speaking()), quietSince: showQuiet });
      showQuiet = hold.quietSince;
      if (hold.done) { showQuiet = null; dispatch({ type: 'show-done' }); }
    } else showQuiet = null;
    if (state.phase === 'lesson') {
      if (course.playing()) samples.push(getScores());
      if (course.complete()) dispatch({ type: 'lesson-done' });
    }
  }

  // What the two bars show of a level (level-panel.js): it draws, this file says where the level is.
  const ui = createLevelPanel({
    document,
    look: () => ({
      phase: state.phase, here: level(), inLevel: inLevel(), playMode: playMode.active(), waiting,
      get loadingText() { return loadingText(); },
      chapterName: order.find(l => l.chapter === chapter)?.chapterName,
      get gates() { return chapterMap(order, chapter, progress.done, { all: ALL_OPEN }).gates; },
      hasNext: Boolean(order[order.indexOf(level()) + 1]), waitsForTap: player.waitsForTap, soundBlocked: Boolean(sound?.blocked),
      canPause: Boolean(pause), showPaused: Boolean(pause?.reasons.includes(SHOW_PAUSE)), quality: quality(), game: state.phase === 'show' && show?.interactive ? renovation.view : null, gameEnding,
    }),
    act: { showPause: () => { if (state.phase !== 'show' || !pause) return; if (pause.reasons.includes(SHOW_PAUSE)) pause.release(SHOW_PAUSE); else pause.hold(SHOW_PAUSE); render(); }, top: () => { if (inLevel()) dispatch({ type: 'map', by: 'top-button' }); else playMode.setMode(!playMode.active()); }, dispatch: event => dispatch(event), walk: id => { if (!playMode.active()) mode(true); walkTo(id); }, begin: () => player.begin(), sound: () => { sound.resume(); render(); },
      choice: id => { if (state.phase !== 'show' || !show?.interactive || pause?.reasons.includes(SHOW_PAUSE)) return; const { changed, view } = renovation.choose(id); if (!changed) return; paintGame(); gameEnding = view.ending; onRuntime('renovation', { phase: view.done ? 'done' : view.pendingYoga ? 'yoga' : 'choice', code: id }); if (view.mood?.line) sayInTurn(view.mood.line); sayInTurn(view.message); render(); if (view.pendingYoga) dispatch({ type: 'game-yoga', by: 'renovation' }); },
      replayGame: () => { if (state.phase === 'result') viaMap(state.level); else if (state.phase === 'show' && show?.interactive) { renovation.reset(); gameEnding = null; paintGame(); render(); } },
      map: () => dispatch({ type: 'map', by: 'game-button' }) },
  });
  function render(scores) { ui.render(scores); }

  // A tap on the 3D view while on the map: the gate under the finger.
  function tap(x, y) {
    if (state.phase !== 'map' || !playMode.active()) return false;
    const hit = gates.hit(x, y, camera);
    // What the tap reached (issue 625: taps on the town and nothing to say where they landed).
    onRuntime('tap', { phase: hit?.level ? 'level' : hit?.chapter ? 'chapter' : 'nothing', code: hit?.level || (hit?.chapter ? `chapter-${hit.chapter}` : `${x.toFixed(2)}:${y.toFixed(2)}`) });
    if (!hit) return false;
    if (hit.level) { if (!hit.open) say('這一關還沒開，先完成前一關。'); else walkTo(hit.level); return true; }
    if (hit.chapter) { if (hit.open) walkTo({ chapter: hit.chapter }); return true; }
    return false;
  }

  drawMap(); render();
  // While a door opens, a show plays or the camera glides to the mat, those move the camera.
  playMode.setHold?.(() => Boolean(doorway.opening || player.busy));
  // 進入瑜伽館 (button, voice): she goes out to the map if she is in a level, walks to the 瑜伽館's
  // door and goes in there; already at that door, straight in. Not when a level switches play mode itself.
  playMode.setLeave?.(() => {
    const id = hallId(), hall = town?.gates.find(g => g.id === id);
    if (driving || !hall || (state.phase === 'map' && !playMode.active())) return null;
    if (state.phase === 'map') { const me = playMode.state; if (Math.hypot(me.x - standAt(hall).x, me.z - standAt(hall).z) < TOWN.reach) return null; }
    return viaMap(id) ? '好，走回瑜伽館。' : null;
  });
  return {
    // A level tool or phrase (coach-tools.js): what the coach says back, or null when it does not
    // apply now (then the phrase means something else, e.g. 「再一次」 in the lesson repeats the movement).
    command(step, by = 'voice') {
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
          dispatch({ type: 'map', by: `command:${by}` }); return '好，回到關卡地圖。';
        case 'again_level':
          if (at !== 'result') return null;
          dispatch({ type: 'again' }); return '好，這一關再做一次。';
        default: return null;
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
      const first = order.find(l => l.kind !== 'hall'), out = { level: first?.id, steps: [] }, step = (name, ok, detail) => out.steps.push({ name, ok, ...(detail ? { detail } : {}) });
      if (state.phase !== 'map') { dispatch({ type: 'map' }); await wait('map', 5000); }
      if (!playMode.active()) mode(true);
      this.command({ name: 'go_level', arguments: { number: first.number } });
      const showOk = await wait('show', showMs); step('show starts', showOk, state.phase);
      // How long the screen is dark or fading at the door (measured, not judged).
      step('entering takes', Number.isFinite(enterTimes?.shown), enterSummary(enterTimes) || 'not measured');
      // The show starts once its music is decoded (at most 4 s after it is built): wait for it.
      for (const end = performance.now() + 8000; showOk && !player.playing && performance.now() < end;) await new Promise(r => setTimeout(r, 100));
      step('the show drives the coach (rig)', showOk && player.playing, show?.build ? 'ported show' : 'dance show');
      // Issue 609 (「表演沒有音樂」 on the iPhone): measured on the device itself, two seconds into the show: the audio
      // clock runs, and where an open microphone would silence the music the microphone has been let go.
      if (showOk && player.playing && selfProbe) { await new Promise(r => setTimeout(r, 2000)); let seen = null; try { seen = selfProbe(); } catch (error) { seen = { ok: false, error: String(error?.message || error) }; } step('issue 609: the show has its sound (audio clock running, microphone let go where it silences music)', Boolean(seen?.ok), seen); }
      // Issue 332 (「表演也要可以改變相機角度」): a finger drag turns the show's camera, held at one second of it.
      if (showOk && player.playing && picture?.canvas) {
        const el = picture.canvas, held = player.held, frames = n => new Promise(r => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
        this.holdShow(player.time); await frames(3);
        const before = camera.position.clone(), p = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 400, bubbles: true }));
        p('pointerdown', 100); for (let x = 120; x <= 220; x += 20) p('pointermove', x); p('pointerup', 220);
        // Up to a second for the camera to get there: three frames were too few on a busy phone (issue 429: turn
        // recorded, camera not yet moved).
        for (let n = 0; n < 60 && camera.position.distanceTo(before) <= .2; n++) await frames(1);
        const adj = player.adjust, moved = +camera.position.distanceTo(before).toFixed(2);
        step('issue 332: a drag turns the show camera', Boolean(adj && Math.abs(adj.turnDeg) > 10 && moved > .2), { adjust: adj, moved });
        player.resetAdjust(); if (held == null) this.holdShow(null);
      }
      dispatch({ type: 'skip' });
      const lessonOk = await wait('lesson', 8000); step('lesson starts', lessonOk && course.playing(), state.phase);
      dispatch({ type: 'map' });
      step('back to the map', await wait('map', 8000), state.phase);
      out.ok = out.steps.every(s => s.ok); out.ms = Math.round(performance.now() - started);
      return out;
    },
    dispatch, update, tap, render,
    // Each animation frame while a show plays (app.js calls it instead of the course or play pose).
    frame: () => player.frame(),
    drivesCoach: () => player.playing,
    // The show has the camera: while it plays, and while the camera glides from its last shot to the mat.
    holdsCamera: () => player.busy,
    // Checks: where the coach's head and feet are on the screen now, during a show.
    showProbe: () => player.probe(),
    // Everything is paused (pause.js, issue 578): a show stands still where it is, its music too; a dance show's
    // end and whatever else waits on the clock here move on by the time it stood still.
    pause() { if (pausedAt != null) return; pausedAt = performance.now(); pausedShow = this.pauseShow(); },
    resume() {
      if (pausedAt == null) return;
      const stood = performance.now() - pausedAt; pausedAt = null;
      if (pausedShow) this.resumeShow(); else if (player.until && Number.isFinite(player.until)) player.until += stood;
      pausedShow = false;
    },
    get paused() { return pausedAt != null; },
    pauseShow() { return state.phase === 'show' && player.pause(); },
    resumeShow() { return player.resume(); },
    // Where the show is now, in seconds (null outside a show): the checks.
    get showTime() { return player.time; },
    // Tests and checks: hold the show at s seconds (null lets it run on).
    holdShow(s) { return player.hold(s); },
    // Play mode turned on or off by hand (button, voice): the panel follows; leaving play mode inside a level ends it.
    // Returns true for the person's own switch, false when a level switched it (app.js: the hall's
    // lesson starts by itself only after the person's).
    playModeChanged(on) {
      // Back in the yoga room its angle limits come back at once: the map's (at least 11° above the
      // ground) left her front view 11° from above after a walk in the town (issue 457).
      if (!on && mapCam.known) polarLimits(false);
      if (driving) return false;
      // The person left play mode in a level, or turned it on during the lesson: the level ends.
      if (state.phase !== 'map' && (!on || state.phase === 'lesson')) {
        token++; player.until = 0; leaveVenue(); course.leave(); state = initialLevelState(); fade?.classList.remove('dark');
        onRuntime('level', { phase: 'map', code: 'left' }); onPhase('map', null);
        if (on) { playMode.setWorld(true); drawMap(); } else scene.background = practiceBackground;
      }
      // 娛樂模式 just turned on, on the map: she walks out of the yoga hall's door (第 1 關) onto
      // the street in front of it, facing away from it (the person, 2026-12-12: 「離開瑜伽館的時候
      // 就要從瑜伽館門口離開」), then the view over the town. Standing at that door counts as used,
      // so she does not go straight back in.
      else if (on && state.phase === 'map') {
        const hall = town?.gates.find(g => g.kind === 'hall');
        if (hall) { playMode.place(standAt(hall).x, hall.spot.street, hall.spot.heading); atDoor = null; fresh = true; }
        mapView();
      }
      render();
      return true;
    },
    inLevel: () => state.phase !== 'map',
    /**
     * Tour: every level once, in order, from 第 1 關. 第 1 關 is the yoga hall: she walks to its door and goes in, the
     * hall is shown for hallMs (its lesson going on as usual), then out to the map. Every other level: she walks to its
     * door, the show plays, she teaches its lesson, and on to the next. After the last one: back to the map, and it ends.
     * It stops when the person leaves a level or the map themselves, or calls stopTour(). Resolves to
     * { walked, of, stopped }. Timing knobs for tests: enterMs (to reach a level), levelMs (show + lesson), hallMs, pauseMs.
     */
    async tour({ enterMs = 120000, levelMs = 15 * 60000, hallMs = 20000, pauseMs = 1500, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
      const my = ++tour.run, alive = () => my === tour.run, list = order.filter((l, i) => l.kind === 'hall' || open(i));
      const until = async (ok, ms) => { const end = performance.now() + ms; while (alive() && !ok() && performance.now() < end) await sleep(250); return alive() && ok(); };
      tour.on = true; onRuntime('tour', { phase: 'start', code: String(list.length) });
      let walked = 0, stopped = null;
      for (const l of list) {
        if (l.kind === 'hall') {
          // Into the hall: from the map she walks to its door; already in the hall she goes out and back in.
          if (state.phase !== 'map') { dispatch({ type: 'map', by: 'tour' }); if (!await until(() => state.phase === 'map', enterMs)) { stopped = alive() ? 'map' : 'stopped'; break; } }
          const said = this.command({ name: 'go_level', arguments: { number: l.number } }, 'tour');
          if (said) say(said);
          if (!await until(() => state.phase === 'map' && !playMode.active(), enterMs)) { stopped = alive() ? `enter ${l.id}` : 'stopped'; break; }
          walked += 1;
          await sleep(hallMs); if (!alive()) { stopped = 'stopped'; break; }
          mode(true); render();   // out to the map, on to 第 2 關
          continue;
        }
        const said = this.command({ name: 'go_level', arguments: { number: l.number } }, 'tour');
        if (said) say(said);
        if (!await until(() => state.level === l.id && state.phase !== 'map', enterMs)) { stopped = alive() ? `enter ${l.id}` : 'stopped'; break; }
        // 'map' while waiting: the person left the level.
        if (!await until(() => state.phase === 'result' || state.phase === 'map', levelMs) || state.phase !== 'result') { stopped = alive() ? (state.phase === 'map' ? 'left' : `timeout ${l.id}`) : 'stopped'; break; }
        walked += 1;
        await sleep(pauseMs); await until(() => !speaking(), 10000);
      }
      const mine = alive();
      if (mine) { tour.run++; if (!stopped) { dispatch({ type: 'map' }); say(`Tour 結束，${walked} 關都走過了。`); } }
      tour.on = false;
      onRuntime('tour', { phase: stopped ? 'stopped' : 'done', code: stopped || String(walked) });
      return { walked, of: list.length, stopped };
    },
    stopTour() { if (!tour.on) return false; tour.run++; return true; },
    get tourRunning() { return tour.on; },
    get enterTimes() { return enterTimes && { ...enterTimes, t0: undefined }; },
    get state() { return { ...state, chapter, showSeconds: player.playing || state.phase === 'show' ? show?.seconds ?? null : null, done: Object.keys(progress.done), levels: order.map(l => ({ id: l.id, number: l.number, name: l.name, chapter: l.chapter })) }; },
  };
}
