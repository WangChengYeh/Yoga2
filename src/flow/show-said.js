// 流程層・關卡 (docs/MODULES.md): a show's buttons, said (issue 984): 暫停, 繼續, 跳過, 快一點, and 拍照 up in the tower. The words are
// coach-tools.js parseShowPhrase()'s; what each does is the button's own (level-panel.js). And the choices on the screen: a show's that asks, and
// who is to be the coach in the Cosplay 館.
import { choiceSaid } from '../coach/talk/coach-tools.js?v=0.21.15';
import { needsTap } from '../devices/display/pick-picture.js?v=0.21.15';
import { sayable } from './level-game.js?v=0.21.15';

/** The one reason in the one pause (pause.js) that the show's button, and the word for it, hold (report 699: 「表演可以跳過也要可以暫停」). */
export const SHOW_PAUSE = 'show-button', LATE = 4000;

/** → said(name, { said }): what she answers, or null when it does not apply now. */
export function createShowSaid({ phase, taught = () => false /* the lesson was in the middle of it: skipped, the level is done */, now = () => performance.now(), player, photo, game, pause, dispatch, render, wardrobe = null }) {
  const does = {
    show_pause() { if (!pause) return null; pause.hold(SHOW_PAUSE); render(); return '好，先停在這裡，想看再說「繼續」。'; },
    show_resume() { if (player.waitsForTap) { player.begin(); return '好，開始。'; } pause?.release(SHOW_PAUSE); render(); return '好，繼續。'; },
    show_back() { return pause?.reasons.includes(SHOW_PAUSE) ? does.show_resume() : null; }, // 「我回來了」「好了」: only to a show that stands still
    show_skip() { if (game().view?.mv) { game().choose(0); return '好，下一首。'; } const done = taught(); dispatch({ type: game().view?.ended ? 'show-done' : 'skip', by: 'said' }); return done ? '好，這一關完成了。' : '好，我們去上課。'; },
    show_end() { if (!game().view?.ended) return null; dispatch({ type: 'show-done', by: 'said' }); return '好。'; }, // the ending's own button
    show_photo() { if (!photo.view.can) return '要到鐵塔上面才能拍照。'; photo.press('take'); return '好，拍一張！'; },
    photo_save() { if (!photo.view.open) return null; const tap = needsTap('存照片'); if (!tap) photo.press('save'); return tap || '好。'; },
    photo_close() { if (!photo.view.open) return null; photo.press('close'); return '好。'; },
    show_faster() { if (!game().view?.acting) return null; pause?.release(SHOW_PAUSE); game().hurry(); return '好。'; },
  };
  const choose = (said, known) => {
    const room = phase() === 'choose', at = room ? wardrobe?.view : phase() === 'show' ? game().view : null; if (!at || at.acting) return null;
    // One rule: words that name a choice on the screen choose it; anything else said in a room may be for the room itself (the 建築公司's
    // description), unless it is a command of the app's (known: 「安靜」「關閉相機」「回報問題」). Choices first, so 「照片」「送出」 said while it listens are the choices, not a house called 「照片」.
    const one = choiceSaid(said, at.options || []);
    if (!one) return !known ? (room ? wardrobe?.heard?.(said) : game()?.heard?.(said)) || null : null; if (one.lacks) return `${one.text}：${one.lacks}。`; const tap = one.tap && needsTap(sayable(one.text)); if (tap) return tap;
    if (room) void wardrobe.choose(one.index, true); else { pause?.release(SHOW_PAUSE); game().choose(one.index); }
    return '好。';
  };
  // 「跳過」 whose show was over before the word came (its button pressed meanwhile, or its own end): it was the show's, or the lesson's first move is skipped.
  let ended = -Infinity; const late = () => ['to-mat', 'lesson'].includes(phase()) && now() - ended < LATE;
  return Object.assign((name, { said, known = false } = {}) => (name === 'show_skip' && late() ? '好，我們去上課。' : name === 'show_choose' ? choose(said, known) : (phase() === 'show' || /photo/.test(name) && photo.view?.can) && does[name] ? does[name]() : null),
    { over() { ended = now(); } }); // over(): the show gives way to its lesson (play-levels.js)
}
