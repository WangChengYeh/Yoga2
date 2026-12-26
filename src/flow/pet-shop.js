// 流程層・寵物店 (docs/MODULES.md; issue 1220): the room where the player sends a photo of their own pet and chooses which one walks with
// her: their own, one of the town's, or none. It says what the bottom bar asks (view) and asks flow/my-pets.js. A room like the
// 建築公司 (company.js) and the Cosplay 館 (wardrobe.js).
import { pickPicture, needsTap, UNREADABLE } from '../devices/display/pick-picture.js?v=0.20.115';

export function createPetShop({ pets, pick = pickPicture, say = () => {}, changed = () => {}, onRuntime = () => {} } = {}) {
  let page = 'main', line = '', busy = false, waits = null; // waits: the one just sent; the line says what became of it
  const tell = t => { line = t; waits = null; changed(); };
  const lineNow = () => { const one = waits && pets.list.find(o => o.id === waits); return one?.state === 'failed' ? one.why || '這張照片看不出是貓還是狗。' : one?.state === 'kept' ? `做好了，${one.name} 跟著你走。` : line; };
  const turn = to => { page = to; line = ''; waits = null; changed(); return true; };
  const nameOf = id => pets.town.find(t => t.id === id)?.name || pets.list.find(o => o.id === id)?.name || '';
  const bring = (id, name) => { pets.bring(id); tell(id ? `好，${name}跟著你走。` : '好，這次不帶寵物。'); return true; };
  const some = (state, what) => { const n = pets.list.filter(o => o.state === state).length; return n ? `，有${n > 1 ? ` ${n} ` : '一'}隻${what}` : ''; }; // two that failed read 「有一隻沒做成」
  const options = () => {
    if (page === 'mine') return [...pets.list.map(o => (o.state === 'kept'
      ? { text: o.name, side: pets.with === o.id ? '現在跟著你' : `一隻${o.pet.kind === 'dog' ? '狗' : '貓'}，按一下帶著走`, does: () => bring(o.id, o.name) }
      : o.state === 'failed' ? { text: o.name, side: '沒做成，按一下看原因', does: () => { tell(o.why || '這張照片看不出是貓還是狗。'); return true; } }
        : { text: o.name, lacks: '看照片中', does: () => false })),
      ...(pets.list.length ? [{ text: '放走一隻', side: '從這支手機拿掉', does: () => turn('remove') }] : []), { text: '回上一頁', does: () => turn('main') }];
    if (page === 'town') return [...pets.town.map(t => ({ text: t.name, side: pets.with === t.id ? '現在跟著你' : '按一下帶著走', does: () => bring(t.id, t.name) })), { text: '回上一頁', does: () => turn('main') }];
    if (page === 'remove') return [...pets.list.map(o => ({ text: o.name, side: '按一下放走', does: () => { pets.remove(o.id); tell(`${o.name}放走了。`); page = 'mine'; changed(); return true; } })), { text: '回上一頁', does: () => turn('mine') }];
    // Where no pet is made from a photo (custom.js): the town's cats and dogs, and none.
    if (pets.custom === false) return [...pets.town.map(t => ({ text: t.name, side: pets.with === t.id ? '現在跟著你' : '按一下帶著走', does: () => bring(t.id, t.name) })), { text: '不帶寵物', ...(pets.with ? { side: `現在跟著的是${nameOf(pets.with)}` } : { lacks: '現在沒帶' }), does: () => bring(null) }];
    return [
      { text: '① 上傳你家寵物的照片', tap: true, ...(busy ? { lacks: '送出中' } : pets.room <= 0 ? { lacks: '最多 4 隻' } : { side: '貓或狗，拍清楚全身' }), does: send },
      { text: '我的寵物', side: `${pets.list.filter(o => o.state === 'kept').length} 隻${some('sent', '在做') || some('failed', '沒做成')}`, does: () => turn('mine') },
      { text: '小鎮的貓狗', side: '不用照片，直接帶', does: () => turn('town') },
      { text: '不帶寵物', ...(pets.with ? { side: `現在跟著的是${nameOf(pets.with)}` } : { lacks: '現在沒帶' }), does: () => bring(null) },
    ];
  };
  async function send() {
    if (busy || pets.room <= 0) return false;
    const photo = await pick().catch(() => { tell(UNREADABLE); return null; }); if (!photo) return false;
    busy = true; tell('送出中…'); const done = await pets.ask(photo); busy = false;
    if (done.ok) { onRuntime('pet-shop', { phase: 'sent' }); tell('收到了！主機看懂照片就做好，好了會自動跟著你，關掉 App 也沒關係。'); waits = pets.list.filter(o => o.state === 'sent').at(-1)?.id || null; } else tell(done.why);
    return done.ok;
  }
  return {
    get view() { return { doing: '寵物店', ask: page === 'mine' ? (pets.list.length ? '我的寵物' : '還沒有：回上一頁上傳一張寵物照片') : page === 'town' ? '帶哪一隻？' : page === 'remove' ? '要放走哪一隻？' : '想帶什麼寵物一起走？', note: pets.with ? `跟著你的：${nameOf(pets.with)}` : '現在沒帶寵物', warning: lineNow(), meters: [], options: options().map(({ does, ...o }, index) => ({ index, ...o })) }; },
    async choose(i) { return (await options()[i]?.does()) || false; },
    chooseById: async () => false,
    /** 「上傳照片」「我要傳照片」: ①. */
    heard(said) { if (page !== 'main' || pets.custom === false || !/^.{0,4}(?:上傳|傳|加|選).{0,6}照片.?$/.test(String(said || '').trim())) return null; const one = options()[0]; if (one.lacks) return `${one.lacks}。`; const tap = needsTap('上傳你家寵物的照片'); if (!tap) void one.does(); return tap || '好。'; },
    tell: t => { if (!busy) tell(t); },
    enter() { turn('main'); say(pets.custom === false ? '歡迎來到寵物店！選一隻小鎮的貓狗，牠就會跟著你走。' : '歡迎來到寵物店！上傳你家寵物的照片，牠就會跟著你走。'); pets.watch(); },
    people: async () => ({ me: '', others: [] }),
  };
}
