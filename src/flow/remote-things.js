// 流程層・使用者自己加的東西，AI 選、本人按 (docs/REMOTE.md, issue 2477; ChengYeh, 2026-12-26, on taking away and on the camera: 「對，兩件都這樣改」): the AI reads
// what there is and asks for one of them to be taken away; the phone names it and what that means, and only the person's press does it (devices/platform/ask-person.js).
const KINDS = Object.freeze({
  pet: { what: '寵物', title: name => `放走「${name}」？`, words: '它會從這支手機的寵物清單拿掉，不再跟著你。要它回來，得再上傳一次照片。', yes: '放走', done: name => `放走了「${name}」。` },
  outfit: { what: '造型', title: name => `移除「${name}」？`, words: '它會從「我的造型」拿掉。這裡沒有復原的按鈕。', yes: '移除', done: name => `移除了「${name}」。` },
  building: { what: '房子', title: name => `移走「${name}」？`, words: '它會從你的街區移走。之後可以用它的 ID 加回來。', yes: '移走', done: name => `移走了「${name}」。` },
});
export const THING_KINDS = Object.freeze(Object.keys(KINDS));
/** pets, outfits, buildings: flow/my-pets.js, my-outfit.js, my-buildings.js, or null where the app has none. ask: createAskPerson's. */
export function createRemoteThings({ pets = null, outfits = null, buildings = null, ask, changed = () => {} }) {
  const of = {
    pet: () => (pets?.list || []).map(o => ({ id: o.id, name: o.name })),
    outfit: () => (outfits?.made || []).map(o => ({ id: o.id, name: `造型 ${o.number}（${o.coach}）`, ...(o.worn ? { worn: true } : {}) })),
    building: () => (buildings?.list || []).map(o => ({ id: o.id, name: o.name || `#${o.id.slice(0, 4)}` })),
  }, from = { pet: pets, outfit: outfits, building: buildings };
  return {
    /** Everything of theirs, numbered within its kind; never the ID: whoever has it can take the thing for themselves. */
    list: () => THING_KINDS.flatMap(kind => of[kind]().map((o, i) => ({ kind, what: KINDS[kind].what, number: i + 1, name: o.name, ...(o.worn ? { worn: true } : {}) }))),
    askRemove(kind, number) {
      const one = of[kind]()[number - 1], how = KINDS[kind]; if (!one) return { ok: false, why: `沒有第 ${number} 個${how.what}，先用 get_my_things 看。` };
      return ask.ask({ about: `remove ${kind}`, title: how.title(one.name), words: how.words, yes: how.yes, does: async () => {
        if (!of[kind]().some(o => o.id === one.id)) return `「${one.name}」已經不在了。`; // gone meanwhile: nothing else in its place
        await from[kind].remove(one.id); changed(); return how.done(one.name);
      } });
    },
  };
}
