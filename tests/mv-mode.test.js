// Issue 1389 put the second mode beside the Tour (Full Class); the MV mode is the third, asked for by ChengYeh 2026-12-31, with no issue of its own.
// The MV mode (the person, 2026-12-31: 「甚至我要一个完全 MV 的」, 「下面的歌曲那边也整个都压掉」): beside the Tour and the Full Class, one song after another
// with its dance, a camera that moves and the words, and nothing else. Run in the levels' real flow (tests/helpers/level-flow.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelFlow, her, standing } from './helpers/level-flow.js';
import { BEATS, FARTHEST, FEWEST, SHOTS, mvCamera, shotsOf } from '../src/show-kit/mv-camera.js';
import { createLevelPanel } from '../src/flow/level-panel.js';
import { createShowSaid } from '../src/flow/show-said.js';
import { classifyControl, runControl } from '../src/coach/talk/voice-controls.js';
import nightclub from '../src/shows/nightclub.js';

const party = options => nightclub.live.create({ mv: true, ...options });
/** The songs as the show has them. */
const songs = () => { const g = party(), out = []; do { out.push(g.song); g.choose(0); } while (g.song !== out[0]); return out; };

test('issue 1389: every song has its shots from its first second to its last, each begun on a part or eight beats on; held still she is gone in to, and the chorus after it goes out', () => {
  assert.equal(songs().length, 8);
  for (const song of songs()) {
    const shots = shotsOf(song), beat = 60 / song.bpm; let at = 0;
    for (const s of shots) { assert.equal(s.from, at, `${song.id}: no gap`); assert.ok(s.to > s.from && SHOTS[s.name]); at = s.to; if (s.name !== 'punch' && s.name !== 'end') assert.ok(s.to - s.from < (BEATS + FEWEST) * beat + 1e-6, `${song.id}: ${s.name} too long`); }
    assert.equal(at, song.duration); assert.equal(shots[0].name, 'open'); assert.equal(shots.at(-1).name, 'end');
    for (const part of song.sections.filter(p => p.freezeBeat != null)) { const i = shots.findIndex(s => s.from === part.start); assert.equal(shots[i].name, 'punch', song.id); assert.equal(shots[i + 1].name, 'drop'); }
    for (let i = 1; i < shots.length; i++) assert.notEqual(shots[i].name, shots[i - 1].name, 'a cut goes to another shot');
    for (const part of song.sections.slice(1)) assert.ok(shots.some(s => s.from === part.start), 'a new part of the song is a new shot');
  }
});

test('issue 1389: the camera: near enough to see her, no farther than the hall\'s drifting lights, never low under her; her face only while she sings and is not turned away; less motion asked for, it stands', () => {
  const where = bone => ({ x: .2, y: bone === 'Head' ? 1.5 : .95, z: .1 });
  for (const song of songs()) for (let t = 0; t < song.duration; t += .25) {
    const { camera: { pos, look, fov } } = mvCamera(song, t, { aspect: .46, where }), off = Math.hypot(pos[0] - look[0], pos[2] - look[2]);
    assert.ok(off <= FARTHEST + 1e-9 && off >= 1.8 && pos[1] >= 1.1 && fov > 20 && fov < 60, `${song.id} ${t}: ${off} ${pos[1]}`);
  }
  const [song] = songs(), faces = of => shotsOf({ ...song }, of).filter(s => s.name === 'face');
  assert.ok(faces(() => 0).length >= 2); assert.equal(faces(() => Math.PI).length, 0); assert.equal(shotsOf({ ...song, lyrics: [] }).filter(s => s.name === 'face').length, 0);
  const s = shotsOf(song)[1], still = t => mvCamera(song, t, { still: true, where }).camera; assert.deepEqual(still(s.from + .1), still(s.to - .1));
  assert.notDeepEqual(mvCamera(song, s.from + .1, { where }).camera, mvCamera(song, s.to - .1, { where }).camera);
  const turned = mvCamera(song, 1, { where, round: () => 1 }).camera, own = mvCamera(song, 1, { where }).camera; assert.notDeepEqual(turned.pos, own.pos); assert.deepEqual(turned.look, own.look);
});

test('issue 1389: the songs go round and round with no end; 下一首 and 上一首 change them; nothing else can be chosen; a drag lasts as long as its shot', () => {
  const game = party(), seen = new Set(); let at = 0; game.step(0);
  for (; at < 1300; at += .25) { game.step(at); seen.add(game.song.id); assert.equal(game.ended, false); }
  assert.equal(seen.size, 8); assert.ok(game.track > 12, 'more than twice round, over the party\'s ten minutes');
  const [first, second] = songs(), g = party(); assert.deepEqual(g.view().options.map(o => o.text), ['下一首', '上一首']); assert.equal(g.view().mv, 'title'); assert.equal(g.view().ask, first.title);
  assert.equal(g.choose(0), true); assert.equal(g.song, second); assert.equal(g.choose(1), true); assert.equal(g.song, first); g.choose(1); assert.equal(g.song, songs()[7], 'before the first is the last');
  g.key(1); assert.equal(g.song, first); g.key(0); assert.equal(g.song, first, 'no other set of songs'); for (const i of [2, 3, 4]) assert.equal(g.choose(i), false);
  g.drag(40, 400); assert.notEqual(g.orbit, 0); g.forward(); assert.equal(g.orbit, 0);
  const usual = nightclub.live.create({}); assert.equal(usual.mv, false); assert.ok(usual.view().options.length >= 4, 'the party in the level is as it was');
});

test('issue 1389: from one song to the next: it goes dark, and the next one comes out of the dark with its name; skipped, the next has its name too; the party has none of it', () => {
  const game = party(), seen = []; game.step(0); for (let t = 0; t < songs()[0].duration + 5; t += .05) { game.step(t); const now = `${game.song.id} ${game.scene}`; if (seen.at(-1) !== now) seen.push(now); }
  const [a, b] = songs(); assert.deepEqual(seen, [`${a.id} title`, `${a.id} on`, `${a.id} out`, `${b.id} title`, `${b.id} on`]);
  game.choose(0); assert.equal(game.scene, 'title'); assert.equal(nightclub.live.create({}).scene, null);
});

test('issue 1389: the first song\'s words are the ones sung, line after line, about as many a second as are sung; none is so long that it reaches the sides', () => {
  const said = readFileSync('docs/examples/neon-heartbeat/lyrics.srt', 'utf8').replace(/[^\u4e00-\u9fff]/g, ''), [first, ...rest] = songs(), of = s => s.lyrics.map(l => l[2]).join('').replace(/[^\u4e00-\u9fff]/g, '');
  assert.equal(of(first), said); for (const s of [first, ...rest]) s.lyrics.forEach(([from, to], i) => assert.ok(from < to && from >= (s.lyrics[i - 1]?.[1] ?? 0), `${s.title} ${from}`));
  for (const s of [first, ...rest]) for (const [, , line] of s.lyrics) for (const part of line.split(/(?<=[，。！？ ])/)) assert.ok([...part].length * 6 <= 88, `${part}: wider than the screen at 6vw a letter`);
});

test('issue 1389: a picture that stood for a moment comes after the sound: her mouth and her steps are not late till the song\'s end', () => {
  const game = party(); game.step(0); for (let t = 0; t < 5; t += .05) game.step(t);
  game.follow(game.trackTime + .05); const near = game.trackTime; assert.ok(Math.abs(near - 5) < .1, 'so little is left alone');
  game.follow(6.2); assert.equal(game.trackTime, 6.2); game.follow(0); assert.equal(game.trackTime, 6.2, 'a sound that has not begun says nothing'); game.setPaused(true); game.follow(9); assert.equal(game.trackTime, 6.2);
});

/** The flow with a show whose game only keeps how it was begun. */
const stage = (options = {}) => { const begun = [], coach = her(), t = levelFlow({ getCoach: () => coach, show: id => { const m = standing({ interactive: true, live: { ...(id === 'nightclub' ? { steers: false } : {}), create: o => { begun.push(o); return { view: () => ({ mv: o.mv, options: [] }), choose: () => true, drag() {}, key() {}, hurry() {}, ended: false }; } } })(id); const build = m.default.build; m.default.build = async a => ({ ...await build(a), live: true, pause() {}, resume() {} }); return m; }, ...options }); return { t, begun, over: async run => { let is; void run.then(r => { is = r; }); await t.until(() => is, 5000); return is; } }; };

test('issue 1389: MV goes straight in from the town, from the yoga hall and from another level, and is over when she leaves; stopped, she is out in the town', async () => {
  for (const from of ['town', 'hall', 'level']) {
    const { t, begun, over } = stage(); try {
      if (from !== 'hall') t.play.setMode(true);
      if (from === 'level') { t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.drivesCoach())); assert.equal(t.flow.fingersForGame(), true, 'steering live game keeps finger drag'); begun.length = 0; }
      const done = t.flow.mv(); assert.equal(t.flow.tourRunning, true);
      assert.ok(await t.until(() => t.flow.state.level === 'nightclub' && t.flow.drivesCoach(), 20000), from); assert.deepEqual([begun.length, begun[0].mv, begun[0].tour], [1, true, false], from);
      assert.equal(t.flow.fingersForGame(), false, 'MV mode leaves fingers for camera gestures');
      await t.until(() => false, 2000); assert.equal(t.flow.tourRunning, true, 'it stays');
      if (from === 'hall') { assert.equal(t.flow.stopTour(), true); assert.equal((await over(done)).stopped, 'stopped'); } else { t.flow.command({ name: 'back_to_map', arguments: {} }); assert.equal((await over(done)).walked, 1); }
      assert.equal(t.flow.tourRunning, false); assert.ok(await t.until(() => t.flow.state.phase === 'map' && !t.flow.leaving())); assert.equal(t.play.active(), true);
      t.flow.dispatch({ type: 'go', id: 'nightclub' }); assert.ok(await t.until(() => begun.length === 2, 20000)); assert.equal(begun[1].mv, false, 'by its own door it is the party again');
      assert.equal(t.flow.fingersForGame(), false, 'Nightclub Party also leaves fingers for camera gestures');
    } finally { t.flow.stopTour(); t.end(); }
  }
});

test('issue 1389: MV pressed at the party begins it where she stands; sent to another level she leaves and it is over; stopped while the screen darkens in the hall, nothing is gone into', async () => {
  const { t, begun } = stage(); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'nightclub' }); assert.ok(await t.until(() => begun.length === 1, 20000));
    void t.flow.mv(); assert.ok(await t.until(() => begun.length === 2)); assert.equal(begun[1].mv, true); assert.equal(t.flow.state.phase, 'show');
    t.flow.command({ name: 'go_level', arguments: { number: 3 } }); assert.equal(t.flow.tourRunning, false);
  } finally { t.end(); }
  const quick = stage(); try { const done = quick.t.flow.mv(); assert.equal(quick.t.flow.stopTour(), true); await quick.t.until(() => false, 1500); assert.equal((await quick.over(done)).stopped, 'stopped'); assert.equal(quick.t.flow.state.phase, 'map'); assert.equal(quick.t.play.active(), false, 'she is in the hall still'); assert.equal(quick.begun.length, 0); } finally { quick.t.end(); }
});

test('issue 1389: the bars: nothing asked, no name and no buttons, the way out says 離開 MV; held it can go on; out of it everything is as before', () => {
  const els = new Map(), make = id => ({ id, textContent: '', hidden: false, style: {}, dataset: {}, attrs: {}, children: [], listeners: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener(k, f) { this.listeners[k] = f; }, replaceChildren(...c) { this.children = c; }, getClientRects: () => [] });
  const document = { documentElement: { dataset: {} }, getElementById: id => els.get(id) || (els.set(id, make(id)), els.get(id)), querySelector: () => null, querySelectorAll: () => [], createElement: () => make('') }; globalThis.document = document;
  let asked = 'unset'; const none = { set() {}, hide() {}, when() {}, refresh() {} }, at = { phase: 'show', here: { number: 15, name: '夜總會' }, inLevel: true, playMode: true, canPause: true, mv: true, game: { ...party().view(), mv: 'on' } };
  const ui = createLevelPanel({ document, look: () => at, act: {}, slots: { choices: { set: v => { asked = v; } }, barTitle: none, caption: none, scores: none } }), $ = id => document.getElementById(id), buttons = () => $('level-buttons').children.map(b => b.textContent);
  ui.render(); assert.equal(asked, null); assert.equal($('level-panel').hidden, true); assert.deepEqual([$('level-title').textContent, ...buttons()], ['']); assert.equal($('play-mode').textContent, '離開 MV'); assert.equal(document.documentElement.dataset.mv, 'on');
  for (const [mv, name] of [['title', songs()[0].title], ['out', ''], ['on', '']]) { at.game.mv = mv; ui.render(); assert.deepEqual([$('level-panel').hidden, $('level-title').textContent, document.documentElement.dataset.mv, ...buttons()], [!name, name, mv]); }
  at.showPaused = true; ui.render(); assert.deepEqual([$('level-panel').hidden, ...buttons()], [false, '繼續']); at.showPaused = false;
  Object.assign(at, { phase: 'enter', waiting: true, loadingText: '下載場地中…' }); ui.render(); assert.deepEqual([$('level-panel').hidden, $('level-title').textContent, $('level-status').textContent], [false, 'MV', '下載場地中…']);
  Object.assign(at, { phase: 'show', mv: false, game: nightclub.live.create({}).view() }); ui.render(); assert.equal('mv' in document.documentElement.dataset, false); assert.ok(asked.options.length >= 4); assert.equal($('play-mode').textContent, '回地圖'); delete globalThis.document;
  const css = readFileSync('src/style.css', 'utf8'); assert.match(css, /html\[data-mv\] \.studio-top [^{]*:not\(#play-mode,#mic-toggle:is\(\[data-tap=can\],\[data-tap=listening\]\),#ai-toggle\[aria-pressed="true"\]\)[^{]*\{display:none!important\}/, 'an AI let in from outside is still shown, and on an iPhone the microphone that a tap has listen (issue 2477)');
});

test('issue 1389: said: MV on and off by the menu\'s own button, one of the three at a time; 跳過 is the next song, not a lesson', async () => {
  for (const s of ['MV', '我要看 MV', '播放MV', '開始 MV 模式', '放音樂影片']) assert.deepEqual(classifyControl(s), { op: 'mv', on: true }, s);
  for (const s of ['停止 MV', '不看 MV 了', 'MV 結束', '離開MV']) assert.deepEqual(classifyControl(s), { op: 'mv', on: false }, s);
  assert.equal(classifyControl('MV 是什麼'), null);
  const pressed = { 'mv-start': 'false', 'tour-start': 'false', 'yoga-start': 'false' }; let clicks = 0;
  const page = { document: { getElementById: id => (id in pressed ? { disabled: false, getAttribute: () => pressed[id], click: () => { clicks++; pressed[id] = pressed[id] === 'true' ? 'false' : 'true'; } } : null), querySelector: () => null }, dispatch() {}, getState: () => ({}) }, run = op => runControl(op, page);
  assert.match(run({ op: 'mv', on: true }), /開始放 MV/); run({ op: 'mv', on: true }); assert.equal(clicks, 1, 'on already'); run({ op: 'mv', on: false }); assert.equal(clicks, 2); pressed['yoga-start'] = 'true'; assert.match(run({ op: 'mv', on: true }), /回地圖/); assert.equal(clicks, 2);
  const chosen = [], sent = [], said = mv => createShowSaid({ phase: () => 'show', player: {}, photo: { view: {} }, game: () => ({ view: { mv, options: [{ index: 0, text: '下一首' }, { index: 1, text: '上一首' }] }, choose: i => chosen.push(i) }), pause: null, dispatch: e => sent.push(e.type), render() {} });
  assert.equal(said(true)('show_skip'), '好，下一首。'); said(true)('show_choose', { said: '上一首' }); assert.deepEqual([chosen, sent], [[0, 1], []]); said(false)('show_skip'); assert.deepEqual(sent, ['skip']);
});

test('issue 1389: the coloured beams of the hall stay behind her in the MV, where its camera comes close; at the party they are where they were', async () => {
  const g = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => g }) };
  const THREE = await import('three'), hall = await (await import('../src/venues/nightclub.js')).default.build({ THREE, quality: { ratio: 1, width: 1280, shadows: false } }), cones = []; hall.group.traverse(m => { if (m.geometry?.type === 'ConeGeometry' && m.material.transparent) cones.push(m); }); assert.equal(cones.length, 4);
  const front = mv => { let z = -9; for (let t = 0; t < 40; t += .5) { hall.update({ t, mv, has: () => false, meter: () => 0 }); hall.group.updateMatrixWorld(true); for (const c of cones) z = Math.max(z, new THREE.Box3().setFromObject(c, true).max.z); } return z; };
  // Issue #3040: Party and MV mode share the same close mvCamera, so the beams stay behind her in both.
  const near = front(true), partyZ = front(false); assert.ok(near < -.6, `the nearest of them: ${near}`); assert.ok(partyZ < -.6, `party beams also stay behind her: ${partyZ}`); hall.dispose(); delete globalThis.document;
});
