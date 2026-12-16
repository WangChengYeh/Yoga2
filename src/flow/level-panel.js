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
export const GAME_ANIM_MS = 2100;

export function createLevelPanel({ document, look, act, slots = createSlots(document),
  timers = { setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: id => clearTimeout(id) } }) {
  // The renovation panel's own UI state (this panel is its only owner): folded or open,
  // the game or the achievements page, and the post-choice animation fold.
  const gameUi = { collapsed: false, page: 'game', animating: false, timer: null };
  const stopAnim = () => { if (gameUi.timer != null) timers.clearTimeout(gameUi.timer); gameUi.timer = null; gameUi.animating = false; };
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
  let meta = null, toolbar = null;
  const div = (cls, text) => { const d = document.createElement('div'); d.className = cls; if (text != null) d.textContent = text; return d; };
  function bar(kind, label, value, max, danger) {
    const row = div('level-game-bar'); row.dataset.kind = kind; row.dataset.danger = danger ? '1' : '';
    const track = div('level-game-track'), fill = div('level-game-fill');
    fill.style.width = `${Math.max(0, Math.min(100, Math.round(value / max * 100)))}%`;
    track.replaceChildren(fill);
    row.replaceChildren(div('level-game-bar-label', label), track, div('level-game-bar-value', String(value)));
    return row;
  }
  function gameChrome(game) {
    if (!panel) return;
    if (!toolbar) { toolbar = div('level-game-toolbar'); panel.appendChild?.(toolbar); }
    if (!meta) { meta = div('level-game-meta'); panel.appendChild?.(meta); }
    if (!game) { toolbar.hidden = true; meta.hidden = true; toolbar.replaceChildren(); meta.replaceChildren(); return; }
    toolbar.hidden = false; meta.hidden = false;
    const unlocked = game.achievements.filter(a => a.unlocked).length;
    const fold = button(gameUi.collapsed ? '⌃ 展開' : '⌄ 收合', 'game-fold', () => {
      stopAnim(); gameUi.collapsed = !gameUi.collapsed; render();
    });
    fold.setAttribute?.('aria-expanded', String(!gameUi.collapsed));
    const tools = [div('level-game-round', game.done ? '結局' : `第 ${game.step + 1}/${game.steps} 輪`)];
    if (!gameUi.collapsed && gameUi.page === 'game')
      tools.push(button(`🏆 成就 ${unlocked}/${game.achievements.length}`, 'game-achievements',
        () => { gameUi.page = 'achievements'; render(); }));
    tools.push(fold);
    toolbar.replaceChildren(...tools);
    meta.dataset.danger = game.danger ? '1' : '';
    if (gameUi.page === 'achievements' && !gameUi.collapsed) {
      const list = div('level-game-achievements');
      list.replaceChildren(...game.achievements.map(a => {
        const item = div('level-game-achievement', `${a.unlocked ? a.icon : '🔒'} ${a.name}`);
        item.dataset.unlocked = a.unlocked ? '1' : '';
        return item;
      }));
      meta.replaceChildren(list);
      return;
    }
    const parts = [
      div('level-game-mood', `${game.mood.icon} Luna「${game.mood.line}」`),
      bar('temp', '🌡️ 體溫', game.vitals.temp, 100, game.vitals.temp <= 30),
      bar('stamina', '💪 體力', game.vitals.stamina, 100, game.vitals.stamina <= 25),
      bar('warmth', '🔥 溫暖', game.warmth, 12, game.warmth < 0),
      bar('comfort', '🛋️ 舒適', game.comfort, 12, game.comfort < 0),
      div('level-game-chips', `🪙 金幣 ${game.coins}　🪵 木材 ${game.wood}`),
    ];
    if (game.danger) parts.push(div('level-game-danger', game.danger));
    if (game.newAchievements.length)
      parts.push(div('level-game-toast', `🏆 成就解鎖：${game.newAchievements.join('、')}！`));
    meta.replaceChildren(...parts);
  }
  // A choice was picked: fold away for the mood/renovation animation, then open on the
  // next round. The ending (or going off to the real yoga lesson) opens at once instead.
  function afterChoice() {
    const at = look(), game = at.phase === 'show' ? at.game : null;
    if (!game || game.done || game.pendingYoga) { stopAnim(); gameUi.collapsed = false; gameUi.page = 'game'; render(); return; }
    stopAnim(); gameUi.collapsed = true; gameUi.animating = true; gameUi.page = 'game'; render();
    gameUi.timer = timers.setTimeout(() => {
      gameUi.timer = null; gameUi.animating = false; gameUi.collapsed = false; render();
    }, GAME_ANIM_MS);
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
    if (!(phase === 'show' && at.game)) { stopAnim(); gameUi.collapsed = false; gameUi.page = 'game'; }
    else if (at.showPaused) stopAnim();
    panel.dataset.collapsed = phase === 'show' && at.game && gameUi.collapsed ? '1' : '';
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
      status.textContent = gameUi.page === 'achievements' && !gameUi.collapsed
        ? `🏆 成就（已解鎖 ${game.achievements.filter(a => a.unlocked).length}/${game.achievements.length}）`
        : game.done ? `${game.message} ${game.prompt}`
        : `${game.step ? `${game.message} ` : ''}${game.prompt}`;
      if (gameUi.page === 'achievements' && !gameUi.collapsed) {
        list.push(button('← 返回遊戲', 'game-back', () => { gameUi.page = 'game'; render(); }));
      } else if (game.done) {
        list.push(button('🔁 再玩一次', 'replay-game', () => { stopAnim(); gameUi.collapsed = false; gameUi.page = 'game'; act.replayGame?.(); }));
        if (!game.dead) list.push(event('🧘 去瑜伽墊上課', { type: 'skip' }));
        list.push(button('🗺️ 回地圖', 'game-map', () => act.map?.()));
      } else for (const c of game.choices) {
        const b = button(c.disabled ? `${c.label}（${c.why}）` : c.label, 'choice',
          () => { if (!gameUi.animating) { act.choice?.(c.id); afterChoice(); } }, { choice: c.id, kind: c.kind });
        b.disabled = c.disabled || Boolean(at.showPaused) || gameUi.animating;
        list.push(b);
      }
    }
    // A show can stand still as well as be skipped (report 699): the one pause (flow/pause.js) holds it all.
    if (phase === 'show' && at.canPause && !at.waitsForTap) list.push(button(at.showPaused ? '繼續' : '暫停', 'show-pause', () => act.showPause()));
    if (phase === 'show' && !at.game?.done) list.push(event(at.game ? '跳過翻修去上課' : '跳過', { type: 'skip' }));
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
  }
  let frames = 0;
  return {
    render, topLabel,
    get gameUi() { return { collapsed: gameUi.collapsed, page: gameUi.page, animating: gameUi.animating }; },
    // Each frame: the top button, the panel's place now and then, the loading line while waiting at the door.
    update() {
      if (++frames % 20 === 0) place();
      topLabel();
      const at = look();
      if (at.waiting && at.phase === 'enter') { const st = $('level-status'), text = at.loadingText; if (st && st.textContent !== text) st.textContent = text; }
    },
  };
}
