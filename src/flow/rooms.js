// 流程層・可以走進去選東西的房間 (docs/MODULES.md): the Cosplay 館 (wardrobe.js), the 建築公司 (company.js) and the 寵物店 (pet-shop.js) are rooms of one kind: no show, no
// lesson, a bottom bar that asks (view), choices by tap and by voice. The flow asks the room of the level it is in; this says which.
import { closeSpan, nameSpan } from '../devices/stage-camera/director.js?v=0.20.49';

const UP = 56; // px, the row of buttons along the top
const UNDER = 14; // px a room's name on its wall keeps under the buttons
const GAP = 6; // px left free between her and the buttons, and the bar, at a level's end on an upright phone
/** Between the lessons and the shows, what lies over the picture does not lie over her: in a room the card of choices at the right of a wide
 *  screen (she stands in the middle of what is left, the room goes on behind the card), at a level's end the bar along the bottom (it hid her
 *  feet on a phone lying down); on an upright phone all of her stands between the buttons as they really lie and the bar, smaller where
 *  the phone's clock leaves less room (the buttons hid the top of her head on Android, issue 2133). On an upright phone the card lies along the bottom: she goes up by half the row of buttons at the top (UP), so
 *  her feet are over the card and the room's name on its wall still under the buttons. Asked each frame with the phase; another phase: the picture is whole again, once. */
export function createClearPicture({ stageCamera, picture, bars, now = () => performance.now() }) {
  let at = -Infinity, was = null, x = 0, y = 0, scale = 1;
  const upright = canvas => canvas.clientHeight > canvas.clientWidth;
  /** All of her between the buttons and the bar: twice the px she goes up, and how much smaller she is (1: not). */
  const between = canvas => {
    const h = canvas.clientHeight, top = bars.above(canvas) + GAP, end = h - bars.covers(canvas) - GAP, { head, feet } = closeSpan(), k = Math.min(1, Math.max(.5, (end - top) / ((feet - head) * h)));
    return [0, h + (feet + head - 1) * h * k - top - end, k];
  };
  /** How far a room goes up (twice the px): as far as its name stays clear of the buttons, wherever the phone's clock or notch pushes them (issue 2147). */
  const up = canvas => Math.min(UP, 2 * (nameSpan(canvas.clientWidth / canvas.clientHeight) * canvas.clientHeight - bars.above(canvas) - UNDER));
  return phase => {
    const canvas = picture?.canvas, over = phase === 'choose' ? () => [bars.cardBeside(canvas), upright(canvas) ? up(canvas) : 0] : phase === 'result' ? () => (upright(canvas) ? between(canvas) : [0, bars.covers(canvas)]) : null;
    if (!over) { if (was) { was = null; stageCamera.shift(); } return; }
    if (!canvas?.clientWidth) return;
    if (was !== phase || now() - at > 250) { at = now(); [x, y, scale = 1] = over(); }
    was = phase; stageCamera.shift(x / 2, y / 2, { width: canvas.clientWidth, height: canvas.clientHeight, scale });
  };
}
/** What did not work, as she says it: steps to press (→) stay on the screen. */
export const failedAloud = why => (why.includes('→') ? `${why.split('。')[0]}。步驟寫在畫面上。` : why);
export function createRooms({ kind, wardrobe, company, pets, say = () => {} }) {
  const room = () => (kind() === 'company' ? company : kind() === 'pets' && pets ? pets : wardrobe);
  return {
    get view() { return room().view; },
    /** aloud: chosen by voice (show-said.js). What did not work is then said too, while the person is still in the room: who speaks from across it does not read. */
    async choose(i, aloud = false) { const at = room(), in_ = kind(), done = await at.choose(i), now = at.view.warning; if (aloud && !done && now && kind() === in_) say(failedAloud(now)); return done; },
    chooseById: id => room().chooseById(id), tell: t => room().tell(t), enter: () => room().enter(),
    heard: said => room().heard?.(said) ?? null, people: THREE => room().people(THREE),
  };
}
