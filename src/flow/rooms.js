// 流程層・可以走進去選東西的房間 (docs/MODULES.md): the Cosplay 館 (wardrobe.js), the 建築公司 (company.js) and the 寵物店 (pet-shop.js) are rooms of one kind: no show, no
// lesson, a bottom bar that asks (view), choices by tap and by voice. The flow asks the room of the level it is in; this says which.
export function createRooms({ kind, wardrobe, company, pets }) {
  const room = () => (kind() === 'company' ? company : kind() === 'pets' && pets ? pets : wardrobe);
  return {
    get view() { return room().view; },
    choose: i => room().choose(i), chooseById: id => room().chooseById(id), tell: t => room().tell(t), enter: () => room().enter(),
    heard: said => room().heard?.(said) ?? null, people: THREE => room().people(THREE),
  };
}
