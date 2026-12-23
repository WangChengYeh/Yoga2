// 流程層・可以走進去選東西的房間 (docs/MODULES.md): the Cosplay 館 (wardrobe.js), the 建築公司 (company.js) and the 寵物店 (pet-shop.js) are rooms of one kind: no show, no
// lesson, a bottom bar that asks (view), choices by tap and by voice. The flow asks the room of the level it is in; this says which.
/** A room's picture: the card of choices lies over its right side on a wide screen, so she stands in the middle of what is left, and the room goes
 *  on behind the card. Asked each frame; inRoom false: the picture is whole again, once. */
export function createBesideCard({ stageCamera, picture, bars, now = () => performance.now() }) {
  let at = -Infinity, card = 0, moved = false;
  return inRoom => {
    const canvas = picture?.canvas; if (!inRoom) { if (moved) { moved = false; at = -Infinity; stageCamera.shift(); } return; }
    if (!canvas?.clientWidth) return;
    if (now() - at > 250) { at = now(); card = bars.cardBeside(canvas); }
    moved = true; stageCamera.shift(card / 2, 0, { width: canvas.clientWidth, height: canvas.clientHeight });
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
