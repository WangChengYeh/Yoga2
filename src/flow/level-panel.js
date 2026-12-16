// 流程層・關卡 (docs/MODULES.md): what a level shows in the two bars: the bottom bar's title, status and buttons,
// and the way-out button at the top. It only draws: look() says where the level is, act does what a button means.
import { el } from '../devices/display/dom.js?v=0.17.99';
import { createSlots } from '../devices/bars/index.js?v=0.17.99';

/**
 * look() → { phase, here: the level or null, inLevel, playMode: on?, waiting: at the door for files, loadingText,
 *            chapterName, gates: the map's buildings, hasNext, waitsForTap, soundBlocked,
 *            game: the renovation game's view or null (flow/renovation-game.js), gameEnding }
 * act    → { dispatch(event), walk(id), begin(), sound(), top(): the top button was pressed,
 *            choice(id): a renovation choice, replayGame(): play the renovation again }
 */
// After a renovation choice the panel folds away this long so Luna's mood pose and the
// renovated room can be seen, then it opens again on the next round (the person, 2026-12-16:
// 「選完後縮小播放動畫 再放大」).
export const GAME_ANIM_MS = 8000;   // fallback; each act carries its own durationMs (subtitles typed slowly + held)
export const BAR_ANIM_MS = 2400;    // one vitals bar grows/shrinks over this long (after the act)
export const CHIP_ANIM_MS = 1800;   // coins/wood count over this long, in the same queue
export const STAT_GAP_MS = 320;     // pause between one stat finishing and the next starting

export function createLevelPanel({ document, look, act, slots = createSlots(document),
  timers = { setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: id => clearTimeout(id) } }) {
  // The renovation panel's own UI state (this panel is its only owner): folded or open,
  // the game or the achievements page, and the post-choice animation fold.
  const gameUi = { collapsed: false, page: 'game', animating: false, timer: null, timers: new Set(), prevBars: {}, prevChips: {}, actSeq: 0, pendingStage: null, sped: false, sub: null, subTimer: null, skipBtn: null, statQueue: [], statAnimating: false, statActive: null, statFast: false };
  const later = (f, ms) => { const id = timers.setTimeout(() => { gameUi.timers.delete(id); f(); }, ms); gameUi.timers.add(id); return id; };
  const stopAnim = () => {
    if (gameUi.timer != null) timers.clearTimeout(gameUi.timer);
    for (const id of gameUi.timers) timers.clearTimeout(id);
    gameUi.timers.clear(); gameUi.timer = null; gameUi.animating = false; gameUi.pendingStage = null;
    gameUi.sped = false; gameUi.sub = null; gameUi.subTimer = null; gameUi.skipBtn = null;
    gameUi.statQueue = []; gameUi.statAnimating = false; gameUi.statActive = null; gameUi.statFast = false;
    if (stage) { stage.hidden = true; stage.replaceChildren(); }
  };
  const $ = id => el(document, id), panel = $('level-panel'), topButton = $('play-mode');
  // The top button has one owner, this panel (issue 656: play-mode.js wrote it too and play-levels.js had to catch
  // its press first): what it says, and its press, which act.top() turns into 回地圖 or into/out of the town.
  topButton?.addEventListener?.('click', () => { act.top?.(); topLabel(); });
  // The button at the top (離開瑜伽館 / 進入瑜伽館) says 回地圖 inside a level (the person,
  // 2026-12-12: 「進到每一關，上方還是寫進入瑜伽館，應該是回地圖」). Its picture follows the page's state (style.css).
  function topLabel() {
    if (!topButton) return;
    const { inLevel, playMode } = look();
    const text = inLevel ? '回地圖' : playMode ? '進入瑜伽館' : '離開瑜伽館';
    if (topButton.textContent !== text) topButton.textContent = text;
    // In the lesson play mode is off and the button would look greyed; inside a level it is the way out.
    const pressed = String(inLevel || playMode);
    if (topButton.getAttribute('aria-pressed') !== pressed) topButton.setAttribute('aria-pressed', pressed);
  }
  // On a wide screen the panel sits bottom left while she teaches, just above the hint and the course bar
  // (whichever is showing), so it covers neither her face nor them. (An upright phone has no such panel: the
  // level's name is the bottom bar's title.)
  function place() {
    if (!panel) return;
    if (!['to-mat', 'lesson'].includes(look().phase)) { panel.style.bottom = ''; return; }
    const box = panel.offsetParent?.getBoundingClientRect?.(); if (!box) return;
    const tops = ['stage-hint', 'stage-playback'].map($).filter(e => e && !e.hidden && e.getClientRects().length).map(e => e.getBoundingClientRect().top);
    const top = Math.min(box.bottom, ...tops);
    panel.style.bottom = `${Math.max(10, Math.round(box.bottom - top + 8))}px`;
  }
  const button = (text, action, onClick, extra = {}) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.dataset.levelAction = action; Object.assign(b.dataset, extra); b.addEventListener('click', onClick); return b; };
  const event = (text, e) => button(text, e.type, () => act.dispatch(e));
  // The renovation game's toolbar (fold/unfold, achievements) and meta area (mood line,
  // vitals as bars, resource chips, achievement page) inside this same bottom bar.
  // Created once; style.css .level-game-* . Hidden outside the game.
  let meta = null, toolbar = null, stage = null;
  function stageEl() {
    if (!stage && panel) {
      stage = div('level-game-stage'); stage.hidden = true;
      stage.addEventListener?.('click', () => skipAct());
      (panel.parentNode || panel).appendChild?.(stage);
    }
    return stage;
  }
  // Stat values in queue order (the person, 2026-12-16: 「數值更新等過場後再觸發，
  // 一個一個更新」): during the act the bars/chips keep their old values; only when
  // the performance and subtitles are over does the panel unfold and the changed
  // stats animate one at a time, in this order, choices disabled until all land.
  const STAT_ORDER = [['temp', 'bar'], ['stamina', 'bar'], ['warmth', 'bar'], ['comfort', 'bar'], ['coins', 'chip'], ['wood', 'chip']];
  const statValue = (game, kind) => kind === 'temp' ? game.vitals.temp : kind === 'stamina' ? game.vitals.stamina
    : kind === 'warmth' ? game.warmth : kind === 'comfort' ? game.comfort : kind === 'coins' ? game.coins : game.wood;
  const statPrev = (kind, type) => (type === 'bar' ? gameUi.prevBars : gameUi.prevChips)[kind];
  function snapStats(game) {
    if (game) for (const [kind, type] of STAT_ORDER)
      (type === 'bar' ? gameUi.prevBars : gameUi.prevChips)[kind] = statValue(game, kind);
  }
  function playNextStat() {
    const item = gameUi.statQueue.shift();
    if (!item) { gameUi.statAnimating = false; gameUi.statActive = null; gameUi.statFast = false; render(); return; }
    gameUi.statActive = item.kind;
    const scale = gameUi.statFast ? .35 : 1;
    const ms = Math.round((item.type === 'bar' ? BAR_ANIM_MS : CHIP_ANIM_MS) * scale);
    // Find this stat's node in the unfolded meta (bars and chips carry data-kind).
    let node = null; const walk = e => { if (e.dataset?.kind === item.kind &&
      (e.className === 'level-game-bar' || e.className === 'level-game-chip')) node = e;
      // HTMLCollection has no forEach (the test fake's array does): calling it
      // threw on the phone and the queue died before the first stat moved
      // (2026-12-16, twice). Spread to a real array first.
      for (const c of [...(e.children || [])]) walk(c); };
    if (meta) walk(meta);
    if (node) {
      node.dataset.anim = item.to > item.from ? 'up' : 'down';
      node.dataset.active = '1';
      // Make the change impossible to miss (the person, 2026-12-16: 「數值更新有bug
      // 等很久沒看到變化」): the panel is scrolled to the stats, the active row is
      // brought into view, a delta badge appears at once, and the status line names
      // the stat that is moving. Small changes (stamina −3 over 2.4 s) were nearly
      // invisible below the long prompt with the panel left scrolled at the choices.
      const label = { temp: '🌡️ 體溫', stamina: '💪 體力', warmth: '🔥 溫暖', comfort: '🛋️ 舒適', coins: '🪙 金幣', wood: '🪵 木材' }[item.kind];
      const delta = item.to - item.from;
      const badge = div('level-game-delta', `${delta > 0 ? '+' : ''}${delta}`);
      node.appendChild?.(badge);
      const status = $('level-status');
      if (status) status.textContent = `${label} ${item.from} → ${item.to} 更新中…`;
      node.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      if (item.type === 'bar') {
        const fill = node.children[1].children[0], valueEl = node.children[2];
        fill.appendChild?.(div('level-game-bar-tip'));
        const max = item.kind === 'warmth' || item.kind === 'comfort' ? 12 : 100;
        const pct = v => `${Math.max(0, Math.min(100, v / max * 100))}%`;
        fill.style.transitionDuration = `${ms}ms`;
        // Force the old width to paint before setting the new one, or the browser
        // may coalesce both into one frame and skip the transition entirely.
        void fill.offsetWidth; void panel?.offsetHeight;
        later(() => { fill.style.width = pct(item.to); }, 16);
        countTo(valueEl, item.from, item.to, ms);
      } else countTo(node.children[1], item.from, item.to, ms);
    }
    later(() => {
      try {
        if (node) { node.dataset.anim = ''; node.dataset.active = '';
          // Real DOM children is read-only (assigning throws and killed the queue
          // mid-update on the phone, 2026-12-16); remove the badge node itself.
          for (const c of [...(node.children || [])]) if (c.className === 'level-game-delta') c.remove?.(); }
      } finally {
        (item.type === 'bar' ? gameUi.prevBars : gameUi.prevChips)[item.kind] = item.to;
        gameUi.statActive = null;
        later(playNextStat, Math.round(STAT_GAP_MS * scale));
      }
    }, ms + 120);
  }
  // The act is over (timer, subtitles done after speeding, or second skip press):
  // unfold, then run the stat queue; choices (or the ending buttons) enable only
  // after the last stat lands. instant (second skip): stats jump to their finals.
  function finishAct({ instant = false, fast = false } = {}) {
    const at = look(), game = at.phase === 'show' ? at.game : null;
    const wasSped = gameUi.sped;
    if (!game) { stopAnim(); gameUi.collapsed = false; render(); return; }
    const queue = STAT_ORDER.flatMap(([kind, type]) => {
      const from = statPrev(kind, type), to = statValue(game, kind);
      return from == null || from === to ? [] : [{ kind, type, from, to }];
    });
    stopAnim(); gameUi.collapsed = false; gameUi.page = 'game';
    if (instant || !queue.length) { snapStats(game); render(); return; }
    gameUi.statQueue = queue; gameUi.statAnimating = true; gameUi.statFast = fast || wasSped;
    render();
    // Start at the top of the panel where the stats are (CSS puts the meta right
    // under the toolbar while the queue runs), not wherever the choices were.
    if (panel) panel.scrollTop = 0;
    playNextStat();
  }
  // Two-stage skip (the person, 2026-12-16: 「可以按跳過加速」): the first press only
  // speeds the subtitles up (finish this line at once, the rest type fast and hold
  // briefly); the second press skips the whole performance and unfolds.
  function skipAct() {
    if (gameUi.statAnimating) { // skip the stat queue: everything to its final value
      const at = look(); stopAnim(); snapStats(at.phase === 'show' ? at.game : null); render(); return;
    }
    if (!gameUi.animating) return;
    const sub = gameUi.sub;
    if (!gameUi.sped && sub && sub.idx < sub.lines.length) {
      gameUi.sped = true;
      if (gameUi.skipBtn) gameUi.skipBtn.textContent = '⏭ 跳過';
      if (gameUi.subTimer != null) { timers.clearTimeout(gameUi.subTimer); gameUi.timers.delete(gameUi.subTimer); gameUi.subTimer = null; }
      if (sub.phase === 'typing') { sub.shown = sub.lines[sub.idx].text.length; drawSub(); holdSub(); }
      else nextSub();
      return;
    }
    finishAct({ instant: true });
  }
  const div = (cls, text) => { const d = document.createElement('div'); d.className = cls; if (text != null) d.textContent = text; return d; };
  // A vitals bar. After a choice it does not jump: the fill grows/shrinks slowly
  // (BAR_ANIM_MS, CSS ease-out) with a glowing tip when rising and a red shake when
  // falling, while the number counts up/down beside it. Warmth/comfort are hidden in
  // the folded bar, so their change is held back and animated on unfold instead.
  function countTo(el, from, to, ms = BAR_ANIM_MS) {
    const steps = Math.max(1, Math.round(ms / 50)); let i = 0;
    const tick = () => { i++; const k = i / steps, e = 1 - (1 - k) ** 3;
      const v = from + (to - from) * e;
      // One decimal while counting: a −3 change over 2.4 s otherwise sits on the
      // same integer for ~0.8 s at a time and looks frozen.
      el.textContent = i >= steps ? String(to) : v.toFixed(1);
      if (i < steps) later(tick, 50); };
    tick();
  }
  function bar(kind, label, value, max) {
    const row = div('level-game-bar'); row.dataset.kind = kind;
    const track = div('level-game-track'), fill = div('level-game-fill');
    const pct = v => `${Math.max(0, Math.min(100, Math.round(v / max * 100)))}%`;
    const prev = gameUi.prevBars[kind];
    // During the act and the stat queue the bar holds its old value; the queue
    // (playNextStat) is the only thing that moves it. Idle with a stale prev
    // (reset/replay) snaps instead of animating out of nowhere.
    const holding = gameUi.animating || gameUi.statAnimating;
    const shown = prev == null || !holding ? value : prev;
    if (!holding) gameUi.prevBars[kind] = value;
    row.dataset.danger = (kind === 'temp' ? shown <= 30 : kind === 'stamina' ? shown <= 25 : shown < 0) ? '1' : '';
    fill.style.width = pct(shown);
    const valueEl = div('level-game-bar-value', String(shown));
    row.dataset.anim = ''; row.dataset.active = '';
    track.replaceChildren(fill);
    row.replaceChildren(div('level-game-bar-label', label), track, valueEl);
    return row;
  }
  // Coins/wood chips: the number counts and the chip bounces on change (no popups).
  function chips(game) {
    const wrap = div('level-game-chips');
    for (const [kind, icon, label, value] of [['coins', '🪙', '金幣', game.coins], ['wood', '🪵', '木材', game.wood]]) {
      const chip = div('level-game-chip'), prev = gameUi.prevChips[kind];
      chip.dataset.kind = kind; chip.dataset.anim = ''; chip.dataset.active = '';
      const holding = gameUi.animating || gameUi.statAnimating;
      const shown = prev == null || !holding ? value : prev;
      if (!holding) gameUi.prevChips[kind] = value;
      chip.replaceChildren(div('level-game-chip-label', `${icon} ${label}`),
        div('level-game-chip-num', String(shown)));
      wrap.appendChild?.(chip);
    }
    return wrap;
  }
  function gameChrome(game) {
    if (!panel) return;
    if (!toolbar) { toolbar = div('level-game-toolbar'); panel.appendChild?.(toolbar); }
    if (!meta) { meta = div('level-game-meta'); panel.appendChild?.(meta); }
    if (!game) { toolbar.hidden = true; meta.hidden = true; toolbar.replaceChildren(); meta.replaceChildren(); return; }
    toolbar.hidden = false; meta.hidden = false;
    const unlocked = game.achievements.filter(a => a.unlocked).length;
    const fold = button(gameUi.collapsed ? '⌃ 展開' : '⌄ 收合', 'game-fold', () => {
      const wasBusy = gameUi.animating || gameUi.statAnimating;
      stopAnim(); if (wasBusy) snapStats(game); gameUi.collapsed = !gameUi.collapsed; render();
    });
    fold.setAttribute?.('aria-expanded', String(!gameUi.collapsed));
    const tools = [div('level-game-round', game.done ? '結局' : `第 ${game.step + 1}/${game.steps} 輪`)];
    if (!gameUi.collapsed && gameUi.page === 'game' && !gameUi.statAnimating)
      tools.push(button(`🏆 成就 ${unlocked}/${game.achievements.length}`, 'game-achievements',
        () => { gameUi.page = 'achievements'; render(); }));
    if (gameUi.animating || gameUi.statAnimating) {
      gameUi.skipBtn = button(gameUi.statAnimating ? '⏭ 跳過數值' : gameUi.sped ? '⏭ 跳過' : '⏩ 加速',
        'game-skip-act', () => skipAct());
      tools.push(gameUi.skipBtn);
    }
    tools.push(fold);
    toolbar.replaceChildren(...tools);
    meta.dataset.danger = game.danger && !gameUi.statAnimating ? '1' : '';
    // Mid-queue renders keep the meta nodes the queue is animating.
    if (gameUi.statAnimating && gameUi.statActive && meta.children?.length) return;
    if (gameUi.page === 'achievements' && !gameUi.collapsed) {
      const list = div('level-game-achievements');
      list.replaceChildren(...game.achievements.map(a => {
        const item = div('level-game-achievement');
        item.dataset.unlocked = a.unlocked ? '1' : '';
        item.replaceChildren(
          div('level-game-achievement-name', `${a.unlocked ? a.icon : '🔒'} ${a.name}${a.unlocked ? ' ✓ 已解鎖' : ''}`),
          div('level-game-achievement-hint', a.hint || ''));
        return item;
      }));
      meta.replaceChildren(list);
      return;
    }
    const parts = [
      div('level-game-mood', `${game.mood.icon} Luna「${game.mood.line}」`),
      bar('temp', '🌡️ 體溫', game.vitals.temp, 100),
      bar('stamina', '💪 體力', game.vitals.stamina, 100),
      bar('warmth', '🔥 溫暖', game.warmth, 12),
      bar('comfort', '🛋️ 舒適', game.comfort, 12),
      chips(game),
    ];
    if (game.danger && !gameUi.statAnimating) parts.push(div('level-game-danger', game.danger));
    if (game.newAchievements.length && !gameUi.statAnimating)
      parts.push(div('level-game-toast', `🏆 成就解鎖：${game.newAchievements.join('、')}！`));
    meta.replaceChildren(...parts);
  }
  // A choice was picked: fold away for the mood/renovation animation, then open on the
  // next round. The ending (or going off to the real yoga lesson) opens at once instead.
  // The stage performance over the scene while the panel is folded: narrator and Luna
  // subtitles typed slowly and held (renovation-game.js timing) and mood particles;
  // the bars hold their old values until the act ends (finishAct's stat queue).
  // No floating numeric popups (the
  // person, 2026-12-16: 「數值彈出效果不好，要直接用長條圖變化」). All nodes/timers
  // are cleaned up by stopAnim (skip, pause, leave).
  function drawSub() {
    const sub = gameUi.sub; if (!sub) return;
    const line = sub.lines[sub.idx]; if (!line) return;
    const text = line.text.slice(0, sub.shown);
    sub.el.textContent = line.who === 'luna'
      ? `Luna：「${text}${sub.shown >= line.text.length ? '」' : ''}` : text;
  }
  function subLater(f, ms) {
    gameUi.subTimer = later(() => { gameUi.subTimer = null; f(); }, ms);
  }
  function holdSub() {
    const sub = gameUi.sub; if (!sub) return;
    sub.phase = 'hold';
    subLater(nextSub, gameUi.sped ? 380 : sub.lines[sub.idx].holdMs);
  }
  function nextSub() {
    const sub = gameUi.sub; if (!sub) return;
    sub.idx++;
    if (sub.idx >= sub.lines.length) {
      gameUi.sub = null;
      // Sped through: unfold shortly after the last line instead of waiting out the act.
      if (gameUi.sped && gameUi.animating) later(() => finishAct({ fast: true }), 450);
      return;
    }
    startSub();
  }
  function startSub() {
    const sub = gameUi.sub; if (!sub) return;
    const line = sub.lines[sub.idx];
    sub.phase = 'typing'; sub.shown = 0;
    sub.el.hidden = false; sub.el.dataset.who = line.who;
    const tick = () => {
      if (!gameUi.animating || gameUi.sub !== sub) return;
      sub.shown++; drawSub();
      if (sub.shown < line.text.length) subLater(tick, gameUi.sped ? 12 : line.typeMs);
      else holdSub();
    };
    tick();
  }
  function playStage(game) {
    const elStage = stageEl(); if (!elStage || !game.act) return;
    const act = game.act, low = look().quality === 'low';
    elStage.hidden = false; elStage.dataset.mood = act.mood || '';
    const sub = div('level-game-subtitle'); sub.hidden = true;
    const parts = div('level-game-particles');
    elStage.replaceChildren(parts, sub);
    // Mood particles (CSS-animated spans; fewer on low quality).
    const glyph = { joy: '✦', sad: '💧', anger: '🔥', surprise: '✧' }[act.mood] || '✦';
    for (let i = 0, n = low ? 7 : 20; i < n; i++) {
      const p = div('level-game-particle', glyph);
      p.style.left = `${8 + (i * 37) % 84}%`;
      p.style.animationDelay = `${(i * 173) % 900}ms`;
      p.style.fontSize = `${13 + (i * 7) % 14}px`;
      parts.appendChild?.(p);
    }
    const lines = act.subtitles || [];
    gameUi.sub = lines.length ? { lines, idx: 0, shown: 0, phase: 'typing', el: sub } : null;
    if (gameUi.sub) startSub();
  }
  function afterChoice() {
    const at = look(), game = at.phase === 'show' ? at.game : null;
    if (gameUi.animating && game?.act?.seq === gameUi.actSeq) return;   // render() already started it
    if (!game || game.pendingYoga) { stopAnim(); gameUi.collapsed = false; gameUi.page = 'game'; render(); return; }
    // Even the ending performs (faint / celebration) folded, then opens on 再玩一次.
    stopAnim(); gameUi.collapsed = true; gameUi.animating = true; gameUi.page = 'game'; render();
    playStage(game);
    gameUi.timer = timers.setTimeout(finishAct, game.act?.durationMs || GAME_ANIM_MS);
  }

  function render(scores) {
    // The top button follows every change of phase at once, not only on a drawn frame: an idle 3D
    // loop left 回地圖 on the map after a level (release test, 2026-12-12).
    topLabel();
    if (!panel) return;
    const at = look(), { phase, here } = at, title = $('level-title'), status = $('level-status'), buttons = $('level-buttons');
    // The bottom bar's title: in a level's lesson it is the level, not a card of its own over the stage (the person,
    // 2026-12-15: 「上面一條，下面一條，不要一直長出新介面」).
    slots.barTitle.set(here && ['to-mat', 'lesson'].includes(phase) ? `第 ${here.number} 關` : '');
    // On the map only the town shows (the person, 2026-12-11: 「不需要上面的第一章關卡 list, 只要有地面」):
    // tap a building or say 「第 N 關」.
    panel.hidden = phase === 'map' || (phase === 'enter' && !at.waiting); // entering: the door, then dark
    panel.dataset.phase = phase;
    panel.dataset.game = (phase === 'show' && at.game) || (phase === 'result' && at.gameEnding) ? '1' : '';
    // Leaving the game (map, lesson, result) cancels the animation fold: no timer may
    // reopen a panel that is no longer the game's. Pausing cancels it too (the fold
    // stays; the person unfolds by hand, choices are disabled while paused anyway).
    if (!(phase === 'show' && at.game)) { stopAnim(); if (at.game) snapStats(at.game); gameUi.collapsed = false; gameUi.page = 'game'; }
    else if (at.showPaused && (gameUi.animating || gameUi.statAnimating)) { stopAnim(); snapStats(at.game); }
    // A new act (a choice, the yoga lesson returning, the ending) folds the panel for
    // its stage performance; afterChoice() then finds it already running.
    if (phase === 'show' && at.game?.act && at.game.act.seq !== gameUi.actSeq) {
      gameUi.actSeq = at.game.act.seq;
      if (!at.game.pendingYoga && !at.showPaused) {
        stopAnim(); gameUi.collapsed = true; gameUi.animating = true; gameUi.page = 'game';
        gameUi.pendingStage = at.game;
        gameUi.timer = timers.setTimeout(finishAct, at.game.act.durationMs || GAME_ANIM_MS);
      }
    }
    if (phase === 'show' && at.game && !at.game.act) gameUi.actSeq = 0;   // reset/replay, not leaving
    panel.dataset.collapsed = phase === 'show' && at.game && gameUi.collapsed ? '1' : '';
    panel.dataset.stat = phase === 'show' && at.game && gameUi.statAnimating ? '1' : '';
    panel.dataset.gamePage = phase === 'show' && at.game ? gameUi.page : '';
    gameChrome(phase === 'show' ? at.game : null);
    // The page knows the level's step: the course bar and its hints hide on the map and in a level
    // outside its lesson (style.css).
    document.documentElement.dataset.levelPhase = phase;
    place();
    if (phase === 'map') {
      title.textContent = `${at.chapterName || ''} · 關卡`;
      status.textContent = '點一棟樓，教練走到門口就進去。';
      buttons.replaceChildren(...at.gates.map(g => { const b = button(`${g.number} ${g.name}${g.done ? ' ✓' : ''}`, 'walk', () => act.walk(g.id), { level: g.id }); b.disabled = !g.open; return b; }));
      return;
    }
    title.textContent = `第 ${here.number} 關 · ${here.name}`;
    const text = { enter: '進場中…', show: '教練表演中', 'to-mat': '走到瑜伽墊…', lesson: '上課中：跟著教練做', result: '過關！' }[phase];
    const fmt = v => (v == null ? '–' : v.toFixed(1));
    if (phase === 'enter' && at.waiting) { status.textContent = at.loadingText; buttons.replaceChildren(); return; }
    status.textContent = phase === 'result' && scores ? `${text} 在鏡頭 ${fmt(scores.inFrame)} · 像教練 ${fmt(scores.match)}` : text;
    if (phase === 'result' && at.gameEnding) status.textContent += ` ${at.gameEnding.text}`;
    const list = [];
    // The renovation game (an interactive show): its prompt and resources in the status line,
    // its choices as buttons in this same bottom bar — no floating card over the scene.
    if (phase === 'show' && at.game) {
      const game = at.game;
      status.textContent = gameUi.statAnimating
        ? (game.done ? '演出結束，數值更新中…' : `${game.message}（數值更新中…）`)
        : gameUi.page === 'achievements' && !gameUi.collapsed
        ? `🏆 成就（已解鎖 ${game.achievements.filter(a => a.unlocked).length}/${game.achievements.length}）`
        : game.done ? `${game.message} ${game.prompt}`
        : `${game.step ? `${game.message} ` : ''}${game.prompt}`;
      if (gameUi.page === 'achievements' && !gameUi.collapsed) {
        list.push(button('← 返回遊戲', 'game-back', () => { gameUi.page = 'game'; render(); }));
      } else if (game.done) {
        if (!gameUi.statAnimating) {
          list.push(button('🔁 再玩一次', 'replay-game', () => { stopAnim(); gameUi.collapsed = false; gameUi.page = 'game'; act.replayGame?.(); }));
          if (!game.dead) list.push(event('🧘 去瑜伽墊上課', { type: 'skip' }));
          list.push(button('🗺️ 回地圖', 'game-map', () => act.map?.()));
        }
      } else for (const c of game.choices) {
        const b = button(c.disabled ? `${c.label}（${c.why}）` : c.label, 'choice',
          () => { if (!gameUi.animating && !gameUi.statAnimating) { act.choice?.(c.id); afterChoice(); } }, { choice: c.id, kind: c.kind });
        b.disabled = c.disabled || Boolean(at.showPaused) || gameUi.animating || gameUi.statAnimating;
        list.push(b);
      }
    }
    // A show can stand still as well as be skipped (report 699): the one pause (flow/pause.js) holds it all.
    if (phase === 'show' && at.canPause && !at.waitsForTap) list.push(button(at.showPaused ? '繼續' : '暫停', 'show-pause', () => act.showPause()));
    if (phase === 'show' && !at.game?.done && !gameUi.statAnimating) list.push(event(at.game ? '跳過翻修去上課' : '跳過', { type: 'skip' }));
    // The phone refused the show's sound (no tap yet): a button that starts it (any tap does too).
    if (phase === 'show' && at.waitsForTap) list.unshift(button('點一下開始表演', 'begin', () => act.begin()));
    else if (phase === 'show' && at.soundBlocked) list.unshift(button('開啟聲音', 'sound', () => act.sound()));
    if (phase === 'result') {
      if (at.gameEnding) list.push(button('🔁 再玩一次', 'replay-game', () => act.replayGame?.()));
      if (at.hasNext) list.push(event('下一關', { type: 'next' }));
      list.push(event(at.gameEnding ? '🧘 再上一次瑜伽課' : '再一次', { type: 'again' }));
      if (at.gameEnding) list.push(button('🗺️ 回地圖', 'game-map', () => act.map?.()));
    }
    // 回地圖 is the button at the top right, not here (the person, 2026-12-12: 「左下不用回地圖，右上才是回地圖」).
    buttons.replaceChildren(...list);
    if (gameUi.pendingStage) { const g = gameUi.pendingStage; gameUi.pendingStage = null; playStage(g); }
  }
  let frames = 0;
  return {
    render, topLabel,
    get gameUi() { return { collapsed: gameUi.collapsed, page: gameUi.page, animating: gameUi.animating, sped: gameUi.sped, statAnimating: gameUi.statAnimating, statActive: gameUi.statActive, statQueue: gameUi.statQueue.map(i => i.kind) }; },
    skipAct,
    // Each frame: the top button, the panel's place now and then, the loading line while waiting at the door.
    update() {
      if (++frames % 20 === 0) place();
      topLabel();
      const at = look();
      if (at.waiting && at.phase === 'enter') { const st = $('level-status'), text = at.loadingText; if (st && st.textContent !== text) st.textContent = text; }
    },
  };
}
