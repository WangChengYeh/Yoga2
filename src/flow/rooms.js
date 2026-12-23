// 流程層・可以走進去選東西的房間 (docs/MODULES.md): the Cosplay 館 (wardrobe.js), the 建築公司 (company.js) and the 寵物店 (pet-shop.js) are rooms of one kind: no show, no
// lesson, a bottom bar that asks (view), choices by tap and by voice. The flow asks the room of the level it is in; this says which.
const UP = 56; // px, the row of buttons along the top
/** Between the lessons and the shows, what lies over the picture does not lie over her: in a room the card of choices at the right of a wide
 *  screen (she stands in the middle of what is left, the room goes on behind the card), at a level's end the bar along the bottom (it hid her
 *  feet on a phone lying down). On an upright phone the card lies along the bottom: she goes up by half the row of buttons at the top (UP), so
 *  her feet are over the card and the room's name on its wall still under the buttons. Asked each frame with the phase; another phase: the picture is whole again, once. */
export function createClearPicture({ stageCamera, picture, bars, now = () => performance.now() }) {
  const OVER = {
    choose: canvas => [bars.cardBeside(canvas), canvas.clientHeight > canvas.clientWidth ? UP : 0],
    result: canvas => [0, bars.covers(canvas)],
    show: canvas => [bars.cardBeside(canvas), 0], // a show that asks: on a phone lying down its card is at the right too (issue 2070)
  };
  let at = -Infinity, was = null, x = 0, y = 0, drawn = 0, last = 0;
  return phase => {
    const over = OVER[phase], canvas = picture?.canvas;
    if (!over) { if (was) { was = null; x = drawn = 0; stageCamera.shift(); } return; }
    if (!canvas?.clientWidth) return;
    const t = now(); if (was !== phase || t - at > (phase === 'show' ? 60 : 250)) { at = t; [x, y] = over(canvas); }
    if (phase === 'show' && was === 'show') { const go = Math.min(1, (t - last) / 1000 * 8); drawn = Math.abs(x - drawn) < 1 ? x : drawn + (x - drawn) * go; } else drawn = x; // the card comes and goes with each question: she glides aside
    last = t; was = phase; stageCamera.shift(drawn / 2, y / 2, { width: canvas.clientWidth, height: canvas.clientHeight });
  };
}
export function createRooms({ kind, wardrobe, company, pets }) {
  const room = () => (kind() === 'company' ? company : kind() === 'pets' && pets ? pets : wardrobe);
  return {
    get view() { return room().view; },
    choose: i => room().choose(i), chooseById: id => room().chooseById(id), tell: t => room().tell(t), enter: () => room().enter(),
    heard: said => room().heard?.(said) ?? null, people: THREE => room().people(THREE),
  };
}
