// 流程層・可以走進去選東西的房間 (docs/MODULES.md): the Cosplay 館 (wardrobe.js), the 建築公司 (company.js) and the 寵物店 (pet-shop.js) are rooms of one kind: no show, no
// lesson, a bottom bar that asks (view), choices by tap and by voice. The flow asks the room of the level it is in; this says which.
import { BODY, LEAP, closeSpan, nameSpan, rowSpan } from '../devices/stage-camera/director.js?v=0.20.117';

const UP = 56; // px, the row of buttons along the top
const UNDER = 14; // px a room's name on its wall keeps under the buttons
const LAND = 700; // ms: the picture comes near again when she has landed
const GAP = 6; // px left free between her and the buttons, and the bar, at a level's end on an upright phone
/** Between the lessons and the shows, what lies over the picture does not lie over her: in a room the card of choices at the right of a wide
 *  screen (she stands in the middle of what is left, the room goes on behind the card), at a level's end the bar along the bottom (it hid her
 *  feet on a phone lying down); on an upright phone all of her stands between the buttons as they really lie and the bar, smaller where
 *  the phone's clock leaves less room (the buttons hid the top of her head on Android, issue 2133). On an upright phone the card lies along the bottom: she goes up by half the row of buttons at the top (UP), so
 *  her feet are over the card and the room's name on its wall still under the buttons. Asked each frame with the phase; another phase: the picture is whole again, once. */
/** leaping(): she jumps with her hands up, glad of the level: her hands and her head left the picture at the top on a phone lying down (issue 2259).
 *  The picture holds the top of her leap while she does, on every screen, and comes near again as she has landed. */
export function createClearPicture({ stageCamera, picture, bars, leaping = () => false, now = () => performance.now() }) {
  let at = -Infinity, was = null, size = '', x = 0, y = 0, scale = 1, landed = -Infinity, high = BODY * 1.01;
  const upright = canvas => canvas.clientHeight > canvas.clientWidth;
  const fit = (canvas, { head, feet }, under) => {
    const h = canvas.clientHeight, top = (upright(canvas) ? bars.above(canvas) : 0) + GAP, end = h - under - GAP, k = Math.min(1, Math.max(.5, (end - top) / ((feet - head) * h)));
    return [0, h + (feet + head - 1) * h * k - top - end, k];
  };
  /** All of her between the buttons and the bar: twice the px she goes up, and how much smaller she is (1: not). */
  const between = canvas => {
    // Lying down the buttons are at the right, beside her, not over her.
    return fit(canvas, closeSpan(high), bars.covers(canvas));
  };
  /** How far a room goes up (twice the px): as far as its name stays clear of the buttons, wherever the phone's clock or notch pushes them (issue 2147). */
  const up = canvas => Math.min(UP, 2 * (nameSpan(canvas.clientWidth / canvas.clientHeight) * canvas.clientHeight - bars.above(canvas) - UNDER));
  /** An upright phone's room: a small phone's card lay over her from the waist down, or the neck, and the trousers she put on were not seen (issue 2647):
   *  then all of her stands between the buttons and the card, smaller if she must, and the room's name goes up out of the picture. */
  const room = canvas => {
    const y = up(canvas), h = canvas.clientHeight, span = rowSpan(canvas.clientWidth / h), card = bars.cardUnder(canvas), over = span.feet * h - y / 2 - (h - card); // px of her the card lies over
    if (!card || over < (span.feet - span.head) * h * .04 /* her soles */) return [0, y];
    const whole = fit(canvas, span, card); return whole[2] < 1 ? whole : [0, y + 2 * (over + GAP)]; // no farther up than she must
  };
  return phase => {
    const canvas = picture?.canvas, over = phase === 'choose' ? () => (upright(canvas) ? room(canvas) : [bars.cardBeside(canvas), 0]) : phase === 'result' ? () => between(canvas) : null;
    if (!over) { if (was) { was = null; stageCamera.shift(); } return; }
    if (!canvas?.clientWidth) return;
    if (phase === 'result') { const t = now(); if (leaping()) landed = t; const e = Math.min(1, Math.max(0, (t - landed) / LAND)), next = LEAP + (BODY * 1.01 - LEAP) * e * e * (3 - 2 * e); if (next !== high) { high = next; at = -Infinity; } }
    const sized = `${canvas.clientWidth}x${canvas.clientHeight}`; if (was !== phase || size !== sized /* the phone turned, or her camera's window went */ || now() - at > 250) { at = now(); size = sized; [x, y, scale = 1] = over(); }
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
    /** Typed in the room's own box. ask(text) → her answer (show-said.js): said, and written where the room has no new line of its own: the answer went nowhere, and the box was only empty again.
     *  out(text) → what she says to the words that leave (「回地圖」, 「離開」, 「下一關」), first, as when they are said: she told who typed 「回家」 to say 「回地圖」, and that became the house to build. */
    typed(text, ask, out = () => null) { const at = room(), before = at.view.warning, answer = out(text) || ask(text); if (!answer) return; say(answer); const now = at.view.warning; if (answer !== '好。' && (!now || now === before)) at.tell(answer); },
    heard: said => room().heard?.(said) ?? null, people: THREE => room().people(THREE),
  };
}
