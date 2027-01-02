// 流程層・關卡 (docs/MODULES.md): what a level shows in the two bars: the bottom bar's title, status and buttons,
// and the way-out button at the top. It only draws: look() says where the level is, act does what a button means.
import { sourceText } from '../devices/language/index.js?v=0.21.37';
import { el } from '../devices/display/dom.js?v=0.21.37';
import { createSlots } from '../devices/bars/index.js?v=0.21.37';

/**
 * look() → { phase, here: the level or null, inLevel, playMode: on?, waiting: at the door for files, loadingText,
 *            chapterName, gates: the map's buildings, hasNext, waitsForTap, soundBlocked, game: level-game.js's view or null }
 * act    → { dispatch(event), walk(id), begin(), sound(), top(): the top button was pressed, choose(index), hurry(), write(text): typed, as if said }
 */
export function createLevelPanel({ document, look, act, slots = createSlots(document) }) {
  const $ = id => el(document, id), panel = $('level-panel'), topButton = $('play-mode');
  // The top button has one owner, this panel (issue 656: play-mode.js wrote it too and play-levels.js had to catch
  // its press first): what it says, and its press, which act.top() turns into 回地圖 or into/out of the town.
  topButton?.addEventListener?.('click', () => { act.top?.(); topLabel(); });
  // The button at the top (離開瑜伽館 / 進入瑜伽館) says 回地圖 inside a level (the person,
  // 2026-12-12: 「進到每一關，上方還是寫進入瑜伽館，應該是回地圖」). Its picture follows the page's state (style.css).
  function topLabel() {
    if (!topButton) return;
    const { inLevel, playMode, mv } = look();
    const text = mv ? '離開 MV' : inLevel ? '回地圖' : playMode ? '進入瑜伽館' : '離開瑜伽館';
    if (sourceText(topButton) !== text) topButton.textContent = text;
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

  let won = false; // the list of what can be won is open, in the question's or the ending's own place
  function render(scores) {
    // The top button follows every change of phase at once, not only on a drawn frame: an idle 3D
    // loop left 回地圖 on the map after a level (release test, 2026-12-12).
    topLabel();
    if (!panel) return;
    const at = look(), game = at.phase === 'show' && !at.waitsForTap ? at.game : null; // before the tap nothing is asked
    const badges = game?.acting ? [] : game?.badges || [], count = `${badges.filter(b => b.won).length} / ${badges.length}`; won &&= badges.length > 0;
    // The MV mode (flow/tour.js): the picture and the song's words, and the way out at the top; no question, no name, no buttons (the person, 2026-12-31:
    // 「下面的歌曲那边也整个都压掉」). style.css hides the rest of the two bars by this mark.
    if (at.mv) document.documentElement.dataset.mv = game?.mv || 'on'; else delete document.documentElement.dataset.mv;
    slots.choices?.set(at.mv ? null : at.wardrobe ? at.wardrobe : !game || game.acting ? null : won ? { ask: `成就 ${count}`, meters: [], options: [], list: badges }
      : game.ended ? { ask: `${game.title}：${game.ask}`, note: [game.points == null ? '' : `${game.points} 分`, game.of ? `看過 ${Math.max(1, game.seen || 0) /* the one on the screen too: a lost 數字門 said 0 */} / ${game.of} 種結局` : '' /* a party has one end (issue 2998) */].filter(Boolean).join(' · '), meters: game.meters, options: [] }
        : { ask: game.ask, warning: game.warning, ...(game.write ? { write: game.write } : {}), ...(game.told ? { told: game.told } : {}), note: `${game.step} / ${game.steps}`, meters: game.meters, options: game.options }, i => act.choose(i), text => act.write?.(text));
    const { phase, here } = at, title = $('level-title'), status = $('level-status'), buttons = $('level-buttons');
    // The bottom bar's title: in a level's lesson it is the level, not a card of its own over the stage (the person,
    // 2026-12-15: 「上面一條，下面一條，不要一直長出新介面」).
    slots.barTitle.set(here && ['to-mat', 'lesson'].includes(phase) ? `第 ${here.number} 關` : at.course || '');
    // On the map only the town shows (the person, 2026-12-11: 「不需要上面的第一章關卡 list, 只要有地面」):
    // tap a building or say 「第 N 關」.
    // With a keyboard or a screen reader there is no tapping a building: there the same list comes up when a key gets to it (style.css; issue 2661).
    panel.hidden = (phase === 'map' && !at.playMode) || (phase === 'enter' && !at.waiting); // entering: the door, then dark
    panel.dataset.phase = phase; panel.setAttribute?.('aria-live', phase === 'map' ? 'off' : 'polite');
    // The page knows the level's step: the course bar and its hints hide on the map and in a level
    // outside its lesson (style.css).
    document.documentElement.dataset.levelPhase = phase;
    place();
    if (at.mv && phase === 'show') { // held (「暫停」 said) or silent: the one button for it; the song's name as it begins; else no bar at all
      const one = at.showPaused ? button('繼續', 'show-pause', () => act.showPause()) : at.soundBlocked ? button('開啟聲音', 'sound', () => act.sound()) : null;
      const name = !one && game?.mv === 'title' ? game.ask : '';
      title.textContent = name; status.textContent = ''; buttons.replaceChildren(...(one ? [one] : [])); panel.hidden = !one && !name; return;
    }
    // Waiting at the door the line counts the seconds: a screen reader says the level's name once, and not the line each second.
    status.setAttribute('aria-live', phase === 'enter' && at.waiting ? 'off' : 'polite');
    if (phase === 'map') {
      title.textContent = `${at.chapterName || ''} · 關卡`;
      status.textContent = '點一棟樓，教練走到門口就進去。';
      buttons.replaceChildren(...at.gates.map(g => { const b = button(`${g.number} ${g.name}${g.done ? ' ✓' : ''}`, 'walk', () => act.walk(g.id), { level: g.id }); b.disabled = !g.open; return b; }));
      return;
    }
    title.textContent = at.mv ? 'MV' : `第 ${here.number} 關 · ${here.name}`;
    const text = { enter: '進場中…', show: '教練表演中', 'to-mat': '走到瑜伽墊…', lesson: '上課中：跟著教練做', result: '過關！', choose: at.wardrobe?.doing === here.name ? '' : at.wardrobe?.doing || '' }[phase]; // a room says what one does in it (flow/rooms.js)
    const fmt = v => (v == null ? '–' : v.toFixed(1));
    if (phase === 'enter' && at.waiting) { status.textContent = at.loadingText; buttons.replaceChildren(); return; }
    status.textContent = phase === 'result' && (scores?.inFrame != null || scores?.match != null) /* the camera was off: no numbers */ ? `${text} 在鏡頭 ${fmt(scores.inFrame)} · 像教練 ${fmt(scores.match)}` : text;
    const list = [];
    // A show can stand still as well as be skipped (report 699): the one pause (flow/pause.js) holds it all.
    if (phase === 'show' && at.canPause && !at.waitsForTap) list.push(button(at.showPaused ? '繼續' : '暫停', 'show-pause', () => act.showPause()));
    if (game?.acting) list.push(button('快一點', 'hurry', () => act.hurry()));
    const wins = badges.length ? [button(won ? (game.ended ? '看結局' : '回到故事') : `成就 ${count}`, 'badges', () => { won = !won; render(); })] : [];
    // At an ending: again, or on to the lesson (or, with the lesson done in the middle, to the level's end).
    if (game?.ended) list.splice(0, list.length, ...wins, button('再玩一次', 'replay', () => act.dispatch({ type: 'replay' })), event(at.taught ? '完成' : '去做瑜伽', { by: 'panel', type: 'show-done' }));
    else if (phase === 'show' && !game?.acting) list.push(...wins, event('跳過', { type: 'skip', by: 'panel' }));
    // The phone refused the show's sound (no tap yet): a button that starts it (any tap does too).
    if (phase === 'show' && at.waitsForTap) list.unshift(button('點一下開始表演', 'begin', () => act.begin()));
    else if (phase === 'show' && at.soundBlocked && !game) // a choice is a tap, and starts it
      list.unshift(button('開啟聲音', 'sound', () => act.sound()));
    if (phase === 'result') { if (at.hasNext) list.push(event('下一關', { type: 'next' })); list.push(event('再一次', { type: at.canReplay ? 'replay' : 'again' })); }
    // Up in the tower: a photo of the whole city; with one on the screen, what can be done with it.
    if (at.photo?.open) { list.splice(0, list.length, button('存照片', 'photo-save', () => act.photo('save')), button('關照片', 'photo-close', () => act.photo('close'))); if (at.photo.said) status.textContent = at.photo.said; }
    else if (at.photo?.can) list.unshift(button('拍照', 'photo', () => act.photo('take')));
    // 回地圖 is the button at the top right, not here (the person, 2026-12-12: 「左下不用回地圖，右上才是回地圖」).
    buttons.replaceChildren(...list);
  }
  let frames = 0;
  return {
    render, topLabel,
    // Each frame: the top button, the panel's place now and then, the loading line while waiting at the door.
    update() {
      if (++frames % 20 === 0) place();
      topLabel();
      const at = look(); if (panel && at.phase === 'map' && panel.hidden === Boolean(at.playMode)) panel.hidden = !at.playMode; // into the hall or out of it: nothing else is drawn anew, and by keyboard the list lay over the lesson
      if (at.waiting && at.phase === 'enter') { const st = $('level-status'), text = at.loadingText; if (st && sourceText(st) !== text) st.textContent = text; }
    },
  };
}
