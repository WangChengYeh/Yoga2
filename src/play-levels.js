// 娛樂模式的關卡 (docs/PLAY_LEVELS.md): the gates on the map, and one level's steps:
// enter (fade into the venue) → show → to the mat → lesson (the normal course engine with the
// level's lessons) → result → map. The steps are a pure reducer (play-levels-state.js); this
// file does what each step needs. Venues and shows are loaded only on entering a level.
import * as THREE from 'three';
import { LEVELS, VENUES, SHOWS } from './levels/index.js?v=0.14.5';
import { CHAPTERS } from './levels/chapters.js?v=0.14.5';
import { levelOrder, isOpen, currentChapter, chapterMap } from './level-layout.js?v=0.14.5';
import { loadProgress, saveProgress, recordDone } from './level-progress.js?v=0.14.5';
import { initialLevelState, reduceLevel } from './play-levels-state.js?v=0.14.5';
import { createGates } from './level-gates.js?v=0.14.5';

// Every level open from the start (the person's choice, docs/PLAY_LEVELS.md): false = one after another.
export const ALL_OPEN = false;
const FADE_MS = 350;

export function setupLevels({ document, scene, camera, playMode, course, getScores = () => null, storage = globalThis.localStorage, onRuntime = () => {}, onPhase = () => {}, say = () => {} }) {
  const order = levelOrder(LEVELS, CHAPTERS);
  let progress = loadProgress(storage), state = initialLevelState(), chapter = currentChapter(order, progress.done);
  let venue = null, venueSky = null, show = null, showUntil = 0, samples = [], token = 0, driving = false;
  // Play mode switched by the level itself (not by the person): playModeChanged ignores these.
  // The practice background, so play mode never keeps a venue's sky as the one to go back to.
  const practiceBackground = scene.background;
  const mode = on => { if (on && !playMode.active()) scene.background = practiceBackground; driving = true; try { playMode.setMode(on); } finally { driving = false; } };
  const gates = createGates(); playMode.world.add(gates.group);
  const $ = id => document.getElementById(id), panel = $('level-panel'), fade = $('level-fade');
  const level = () => order.find(l => l.id === state.level) || null;
  const open = index => isOpen(order, progress.done, index, { all: ALL_OPEN });

  function drawMap() { gates.show(chapterMap(order, chapter, progress.done, { all: ALL_OPEN })); }
  const wait = ms => new Promise(done => setTimeout(done, ms));
  async function fadeTo(dark) { fade?.classList.toggle('dark', dark); await wait(FADE_MS); }

  function setBackground() { if (venueSky != null) scene.background = new THREE.Color(venueSky); }
  function leaveVenue() {
    if (venue) { scene.remove(venue.group); venue.dispose?.(); }
    venue = null; venueSky = null; show = null;
  }

  function dispatch(event) {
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
        await fadeTo(false);
      }
      return;
    }
    if (state.phase === 'enter') {
      await fadeTo(true); if (my !== token) return;
      leaveVenue();
      try {
        const [venueModule, showModule] = await Promise.all([VENUES[here.venue](), here.show ? SHOWS[here.show]() : null]);
        if (my !== token) return;
        venue = await venueModule.default.build({ THREE, quality: 'normal' });
        show = showModule?.default || null;
      } catch (error) {
        onRuntime('level-error', { code: String(error?.message || error).slice(0, 120) });
        await fadeTo(false); dispatch({ type: 'map' }); return;
      }
      if (my !== token) { leaveVenue(); return; }
      scene.add(venue.group); venueSky = venue.sky ?? null;
      // The coach starts at the venue's centre: play mode again, without the open map.
      mode(false); mode(true); playMode.setWorld(false); setBackground();
      progress = { ...progress, last: here.id }; saveProgress(progress, storage);
      await fadeTo(false); if (my !== token) return;
      dispatch({ type: 'entered' });
      return;
    }
    if (state.phase === 'show') {
      // A dance show (stage one, step 1); a ported show plays through show-player.js (step 2).
      playMode.run([{ name: 'dance', arguments: { style: show.dance || 'happy', seconds: show.seconds || 10 } }]);
      showUntil = performance.now() + (show.seconds || 10) * 1000;
      return;
    }
    if (state.phase === 'to-mat') {
      showUntil = 0;
      mode(false); setBackground();
      course.use({ id: `level:${here.id}`, name: here.name, lessons: here.lessons });
      samples = [];
      dispatch({ type: 'at-mat' });
      return;
    }
    if (state.phase === 'lesson') { course.start(); return; }
    if (state.phase === 'result') {
      const avg = key => { const v = samples.map(s => s?.[key]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const scores = { inFrame: avg('inFrame'), match: avg('match') };
      progress = recordDone(progress, here.id, scores); saveProgress(progress, storage);
      chapter = currentChapter(order, progress.done);
      mode(true); playMode.setWorld(false); setBackground();
      playMode.run([{ name: 'jump', arguments: { times: 2 } }]);
      render(scores);
      const next = order[order.indexOf(here) + 1];
      say(`第 ${here.number} 關完成了！${next ? `可以說「下一關」去${next.name}，或說「回地圖」。` : '全部的關卡都完成了。'}`);
    }
  }

  // Each frame (from app.js): the show's end, the lesson's end and its scores.
  function update() {
    if (state.phase === 'show' && showUntil && performance.now() >= showUntil) dispatch({ type: 'show-done' });
    if (state.phase === 'lesson') {
      if (course.playing()) samples.push(getScores());
      if (course.complete()) dispatch({ type: 'lesson-done' });
    }
  }

  // The panel over the stage: where we are and what can be pressed.
  function render(scores) {
    if (!panel) return;
    const here = level(), title = $('level-title'), status = $('level-status'), buttons = $('level-buttons');
    panel.hidden = state.phase === 'map' && !playMode.active();
    panel.dataset.phase = state.phase;
    const button = (text, event, extra = {}) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.dataset.levelAction = event.type; Object.assign(b.dataset, extra); b.addEventListener('click', () => dispatch(event)); return b; };
    if (state.phase === 'map') {
      const map = chapterMap(order, chapter, progress.done, { all: ALL_OPEN });
      title.textContent = `${order.find(l => l.chapter === chapter)?.chapterName || ''} · 關卡`;
      status.textContent = '走到關卡門前點一下，或點下面的關卡。';
      buttons.replaceChildren(...map.gates.map(g => { const b = button(`${g.number} ${g.name}${g.done ? ' ✓' : ''}`, { type: 'go', id: g.id }, { level: g.id }); b.disabled = !g.open; return b; }));
      return;
    }
    title.textContent = `第 ${here.number} 關 · ${here.name}`;
    const text = { enter: '進場中…', show: '教練表演中', 'to-mat': '走到瑜伽墊…', lesson: '上課中：跟著教練做', result: '過關！' }[state.phase];
    const fmt = v => (v == null ? '–' : v.toFixed(1));
    status.textContent = state.phase === 'result' && scores ? `${text} 在鏡頭 ${fmt(scores.inFrame)} · 像教練 ${fmt(scores.match)}` : text;
    const list = [];
    if (state.phase === 'show') list.push(button('跳過', { type: 'skip' }));
    if (state.phase === 'result') { if (order[order.indexOf(here) + 1]) list.push(button('下一關', { type: 'next' })); list.push(button('再一次', { type: 'again' })); }
    list.push(button('回地圖', { type: 'map' }));
    buttons.replaceChildren(...list);
  }

  // A tap on the 3D view while on the map: the gate under the finger.
  function tap(x, y) {
    if (state.phase !== 'map' || !playMode.active()) return false;
    const hit = gates.hit(x, y, camera);
    if (!hit) return false;
    if (hit.level) { if (!hit.open) say('這一關還沒開，先完成前一關。'); else dispatch({ type: 'go', id: hit.level }); return true; }
    if (hit.chapter && hit.open) { chapter = hit.chapter; drawMap(); render(); return true; }
    return false;
  }

  drawMap(); render();
  return {
    dispatch, update, tap, render,
    // Play mode turned on or off by hand (button, voice): the panel follows; leaving play mode inside a level ends it.
    playModeChanged(on) {
      if (driving) return;
      // The person left play mode in a level, or turned it on during the lesson: the level ends.
      if (state.phase !== 'map' && (!on || state.phase === 'lesson')) {
        token++; showUntil = 0; leaveVenue(); course.leave(); state = initialLevelState(); fade?.classList.remove('dark');
        onRuntime('level', { phase: 'map', code: 'left' }); onPhase('map', null);
        if (on) { playMode.setWorld(true); drawMap(); } else scene.background = practiceBackground;
      }
      render();
    },
    inLevel: () => state.phase !== 'map',
    get state() { return { ...state, chapter, done: Object.keys(progress.done), levels: order.map(l => ({ id: l.id, number: l.number, name: l.name, chapter: l.chapter })) }; },
  };
}
