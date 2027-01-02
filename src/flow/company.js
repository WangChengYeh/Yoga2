// 流程層・建築公司 (docs/MODULES.md; issue 1007): the room where the player asks for a building of their own. It says what the bottom bar asks
// (view), takes what is said there as the description (heard), and asks flow/my-buildings.js to send it. Like the Cosplay 館 (wardrobe.js).
import { failedAloud } from './rooms.js?v=0.21.37';
import { pickPicture, needsTap, UNREADABLE } from '../devices/display/pick-picture.js?v=0.21.37';
import { stringOf } from './my-buildings.js?v=0.21.37';
import { LEVELS } from '../levels/index.js?v=0.21.37';
import { copyText } from '../devices/display/copy-text.js?v=0.21.37';

const shown = s => (/^[0-9a-f]{16}$/.test(s) ? `#${s.slice(0, 8)}` : s), LONG = t => (/[\u3400-\u9fff]/.test(t) ? 18 : 32 /* English letters are narrower */), PAGE = 12 /* houses, or strings, on one page */, cut = t => (t.length > LONG(t) ? `${t.slice(0, LONG(t))}…` : t);
const STATE = { sent: '排隊中', building: '蓋房子中', kept: '在你的街區', failed: '沒蓋成' };
// Some recognisers write Simplified: what was said is understood in one writing, and kept as it was written.
const SIMPLE = '对馆楼场园厅桥庄栋间宫庙厂盖个这么没还说开帮请张传选别错现来谢钱为时几门里颜让确问题随离见换条单动块独欢样决议荐难当乐', FULL = '對館樓場園廳橋莊棟間宮廟廠蓋個這麼沒還說開幫請張傳選別錯現來謝錢為時幾門裡顏讓確問題隨離見換條單動塊獨歡樣決議薦難當樂', understood = t => t.replace(/./g, c => FULL[SIMPLE.indexOf(c)] ?? c);
export function createCompany({ mine, pick = pickPicture, copy = copyText, say = () => {}, here = () => true /* still in this room */, changed = () => {}, onRuntime = () => {}, go = () => null /* walk to a level by id (play-levels.js) → what she says, or null */ } = {}) {
  let page = 'main', found = { title: '', list: [], at: 0 }, people = [], peopleAt = 0, named = '' /* this device's string's name */, text = '', photo = null, listening = false /* false | 'words' | 'id' | 'pair' | 'redo' */, redoing = null /* the one being made again */, line = '', busy = false;
  const tell = t => { line = t; changed(); };
  // What was asked in words the room itself understands and did not work is said too (a choice by its name: rooms.js choose).
  const failed = (why, aloud) => { tell(why); if (aloud && why && here()) say(failedAloud(why)); };
  // Asked on the first page, 「想蓋什麼樣的房子？」, until there is a wish; then ① or 「改成…」 changes it.
  const hears = () => listening || (page === 'main' && !text && !busy ? 'words' : false);
  // What is said here is a house, unless the whole of it is one of these (its last 耶, 啦… left out): thinking, a yes, no more; 「好，送出」「蓋吧」 is ③.
  const THINKING = /^(?:[嗯呃喔]|那個|(?:讓|等)?我?(?:還在|再|先)?想(?:一下|一想|想看?)?|我?想不(?:出來|到)|我?沒(?:什麼)?想法|都(?:可以|好|行)|等等我?|等我?一下|我?(?:還)?不知道|(?:我)?還?沒想好|不想蓋了?|沒有了?|沒了|沒事|好[的啊了]?|就?這樣(?:就好)?|可以了?|沒問題|ok|確定|我?說完了|謝謝你?|對啊?|是的?|隨便|我?不會(?:說|講)?|教我|我?不是|不對)$/i;
  const // 「不要蓋了」「不要送」 is no; 「不要屋頂」 is a wish.
    CANCEL = /^(?:(?:幫我)?取消|返回|回去|算了|(?:我|那|就|先|還是|都)*(?:不要?|不用|不想要?|別)再?(?:重?做|蓋|送出?去?|加|改)?(?:這[個棟間]|房子)?了?[吧啊]?)$/, PHOTO = /^(?:我|想|要|幫我|再|請)*(?:加|放|選|上傳|傳)一?張?照片[吧了]?$/;
  // Out of here, or the wish anew; asked, not wished: answered (「可以蓋圖書館嗎」 is a wish).
  const LEAVES = /^(?:我想|我要|先)*(?:回家|回去|走吧|走了|離開|再見|掰掰|拜拜)了?$/, ANEW = /^(?:我想|我要|全部|可以|想)*(?:重新說|重說|重來|重新來|蓋別的|蓋別棟|換一個|換一棟|換別的|說錯了)[了嗎]?$/;
  const BARE = /^(?:我想要?|我要|想要?|幫我|請|來)*蓋(?:一?[棟間個座])?(?:房子|房屋|建築)$/; // no word on which
  const SENDS = t => t.length <= 10 && (/送出/.test(t) && !/不|別|還沒|等|怎麼|嗎/.test(t) || /^(?:好|那|就|請|可以|開始|幫我|我要|直接|這樣)*蓋(?:這個|這棟|這間|起來|房子)?[吧了]?$/.test(t));
  const ASKED = [[/照片.*嗎$|怎麼.*照片/, '可以，請按「② 加一張照片」。'], [/送出.*嗎$|怎麼送/, '說「送出」，我就請主機開始蓋。'], [/幾棟|多少棟|(?:^|蓋|有|剩)幾[間個](?:房子|房屋)?[嗎啊呀]?$/, () => `還可以蓋 ${Math.max(0, mine.room)} 棟。`], [/^(?:我|這裡|這)(?:現在)?(?:在|是)哪|去哪|哪些地方/, '這裡是建築公司。想蓋房子就說說看，要離開就說「回地圖」。'], [/多久|幾天|什麼時候|好了[嗎沒]|在哪|哪裡/, '蓋好會出現在「我的街區」，關掉 App 也沒關係。'], [/錢|免費|為什麼|怎麼/, null], [/什麼|哪些|建議|推薦|範例|你決定|你選/, '什麼房子都可以，例如：「海邊的紅色燈塔，裡面有海豚表演」。']];
  // With a wish kept, these add to it (the builder reads all of it); ① says it anew; anything else she asks about.
  // Said to her, not of a house: 「早安」「你好棒」「聽不懂」「我累了」.
  const CHAT = /^(?:你|妳)?(?:早|早安|午安|晚安|哈囉|哈+|嗨|hi|hello|好?棒|太棒了?|好厲害|好(?:漂亮|可愛|酷|美|玩))[啊的了]?$|^(?:你|妳)(?:好|是誰|叫什麼.*|幾歲)[啊呀]?$|^我?(?:聽|看)?不[懂到]了?$|^什麼意思$|^再說一[次遍]$|^我?(?:有點|好|很|肚子|口)*(?:累|餓|渴|冷|熱|無聊|睏)(?:死?了)?$|^(?:不會?|沒有?)痛了?$|^(?:轉身|跳舞|唱歌|講笑話)$/i;
  const note = t => { text = t.slice(0, 500); listening = false; tell(''); return `好，我記下來了：「${cut(text)}」。要送出就說「送出」，要改就說「改成…」。`; };
  let offer = ''; // another house said while one is kept: hers to ask, the person's to say 「對」
  const YES = /^(?:對|好|是|我?要|可以|ok|yes|嗯|就這樣|改|沒錯|當然|正確|就是這個)+[啊的呀吧]*$/i, ADDS = /^(?:改|換|再|還要|還有|加|不要|不想要|不用|把|我想|我要|想要|想蓋|幫我蓋|蓋|要|裡面|外面|旁邊|門口|屋頂|顏色)/, MORE = /^\W*(?:please |i want to |can you )?(?:add|also|and|with|change|make|put|give|more|no|without|remove|paint|turn)\b/i /* in English */, kept = () => `想蓋的是「${cut(text)}」。要送出就說「送出」，要改就說「改成…」，想蓋別的就說「重新說」。`;
  const turn = to => { page = to; line = ''; listening = false; changed(); return true; };
  // Long lists by the page, newest first: only the last 12 stood there, under 「14 棟」 and 「看到你所有的房子」, and the older ones nowhere.
  const paged = (all, at, unit, show, back) => { const left = all.length - at - PAGE, to = n => { line = ''; show(n); changed(); return true; };
    return { now: all.slice(at, at + PAGE), rest: [...(left > 0 ? [{ text: '看更早的', side: `還有 ${left} ${unit}`, does: () => to(at + PAGE) }] : []), { text: '回上一頁', does: () => (at > 0 ? to(at - PAGE) : turn(back)) }] }; };
  const nth = at => (at > 0 ? `（第 ${at / PAGE + 1} 頁）` : ''); // another question is read from its top (devices/bars): the next page stood scrolled to its end
  const options = () => {
    if (mine.closed) return []; // no building of a player's here (custom.js): the room says so and needs no host
    // One kept is one to go to (issue 1066: 「不知道我的房子在哪裡？」): a tap walks her there, as 「去<its name>」 does.
    // Issue 1075: one out of the block; its ID is said, so it can come back.
    // Issue 1083: a tap copies that one's ID, to paste in a message to a friend.
    if (page === 'ids') return [...mine.list.filter(o => o.state === 'kept').map(o => ({ text: o.name || `#${o.id.slice(0, 4)}`, side: '按一下複製 ID', does: async () => { const done = await copy(o.id); tell(done ? `已複製「${o.name || '這一棟'}」的 ID：${o.id}，貼給朋友就好。` : `沒辦法自動複製，請長按選取：${o.id}`); return done; } })), { text: '回上一頁', does: () => turn('mine') }];
    // Issues 1084, 1075: what a string has, or the public list; each with its picture; a tap brings it into the block.
    if (page === 'browse') { const { now, rest } = paged(found.list, found.at, '棟', seeHouses, found.back); return [...now.map(o => { const here = mine.list.some(m => m.id === o.id && m.state !== 'failed');
      // Still in the town (the person: 「這三棟先在core 內」): a tap walks there, no second copy.
      if (o.core && LEVELS.some(l => l.id === o.core)) return { text: o.name, ...(o.picture ? { picture: o.picture } : {}), side: '在小鎮裡，按一下走過去', does: () => { const said = go(o.core); if (said) say(said); return Boolean(said); } };
      // Two taps (issue 1104: 「改成：第一次加進來，第二次才走過去」): the first adds it, the next (once it is here) walks her there.
      const name = o.name || `#${o.id.slice(0, 4)}`, pic = o.picture ? { picture: o.picture } : {}, kept = mine.list.find(m => m.id === o.id && m.state === 'kept');
      if (kept) return { text: name, ...pic, side: '按一下走過去', does: () => { const said = go(`own-${o.id.slice(0, 8)}`); if (said) say(said); return Boolean(said); } };
      if (here) return { text: name, ...pic, lacks: '下載中，好了再按一下' };
      return { text: name, ...pic, ...(mine.room <= 0 ? { lacks: '街區滿了' } : { side: '按一下加進來' }),
        does: async () => { tell('加入中…'); const done = await mine.take(o.id); tell(done.ok ? `加好了「${name}」，下載好之後再按一下就走過去。` : done.why); return done.ok; } }; }), ...rest]; }
    // Issue 1088: the public strings; a tap shows that one's buildings.
    if (page === 'strings') { const { now, rest } = paged(people, peopleAt, '個', n => { peopleAt = n; }, 'mine'); return [...now.map(p => ({ text: `${shown(p.id)}${p.id === mine.me || (named && p.id === named) ? '（你）' : ''}`, side: `${p.count} 棟：${p.names.slice(0, 2).join('、')}`, does: () => browse(p.id, 'strings') })), ...rest]; }
    // Issue 1241 (「要可以重做、然後更新」): one of one's own, said again; the old one stays until the new one comes.
    if (page === 'redo') return [...mine.list.filter(o => o.state === 'kept' && o.from !== 'other').map(o => ({ text: o.name || `#${o.id.slice(0, 4)}`, ...(o.redo ? { lacks: '重做中' } : { side: o.why ? '上次沒重做成' : '按一下說要怎麼改' }),
      does: () => { redoing = o; listening = 'redo'; tell(`${o.why ? `上次：${o.why}` : ''}請按麥克風說，或打「${o.name || '這一棟'}」要怎麼改，例如：「水更真實，加一座大滑水道」`); return true; } })), { text: '回上一頁', does: () => turn('mine') }];
    if (page === 'remove') return [...mine.list.map(o => ({ text: o.name || `#${o.id.slice(0, 4)}`, side: '按一下移走', does: async () => { await mine.remove(o.id); tell(`移走了「${o.name || '這一棟'}」。要加回來，用 ID：${o.id}`); page = 'mine'; changed(); return true; } })), { text: '回上一頁', does: () => turn('mine') }];
    if (page === 'mine') return [...mine.list.map(o => (o.state === 'kept' ? { text: o.name || `#${o.id.slice(0, 4)}`, side: '按一下走過去', does: () => { const said = go(`own-${o.id.slice(0, 8)}`); if (said) say(said); return Boolean(said); } }
      // Not made: a tap says why. Made, but it did not fit on this device: a tap fetches it again.
      : o.state === 'failed' ? { text: o.name || `#${o.id.slice(0, 4)}`, side: o.unkept ? '存不下，按一下再拿一次' : STATE.failed, does: () => { const got = o.unkept ? mine.again(o.id) : { ok: false, why: o.why || '這一棟沒有蓋成。' }; tell(got.ok ? '再拿一次，下載中…' : got.why); return true; } }
      : { text: o.name || `#${o.id.slice(0, 4)}`, lacks: STATE[o.state] || o.state, does: () => false })),
      // Issue 1075: a building goes to a friend by its ID; one of theirs comes in by the ID they give.
      { text: '我的字串', side: named || '複製給朋友', does: async () => { const mine_ = named || mine.me, done = await copy(mine_); tell(done ? `已複製你的字串：${mine_}。朋友輸入它，就能看到你所有的房子。` : `沒辦法自動複製，請長按選取：${mine_}`); return done; } },
      ...(mine.list.some(o => o.state === 'kept') ? [{ text: '房子的 ID', side: '複製給朋友', does: () => turn('ids') }] : []),
      ...(mine.list.some(o => o.state === 'kept' && o.from !== 'other') ? [{ text: '重做一棟', side: '說要怎麼改，好了自動換新', does: () => turn('redo') }] : []),
      ...(mine.list.length ? [{ text: '移走一棟', side: '可以用 ID 加回來', does: () => turn('remove') }] : []),
      // Binding a new phone (「做「綁定碼」功能」): a code here, given on the new one, and it has this string and its buildings.
      { text: '綁定新手機', side: '給一個綁定碼', does: async () => { tell('拿綁定碼中…'); const got = await mine.pairCode(); tell(got.ok ? `綁定碼：${got.code}（${got.minutes} 分鐘內有效，只能用一次）。在新手機的建築公司 → 我的街區 → 輸入綁定碼。` : got.why); return got.ok; } },
      { text: '輸入綁定碼', side: '這支手機用同一個字串', does: () => { listening = 'pair'; tell('請按麥克風說，或打另一支手機給的 6 位數綁定碼'); return true; } },
      { text: '看別人的房子', side: '輸入字串或 ID', does: () => { listening = 'id'; tell('請按麥克風說，或打朋友給你的字串或房子的 ID（16 個英文字母和數字）'); return true; } },
      { text: '公開的房子', side: '大家蓋的', does: () => browse('') },
      { text: '公開的字串', side: '每個人蓋的', does: strings },
      { text: '回上一頁', does: () => turn('main') }];
    const lost = mine.list.filter(o => o.state === 'failed').length; return [
      { text: '① 說說想要的房子', side: text ? cut(text) : '還沒說', does: () => { listening = 'words'; tell('請按麥克風說，或打字，例如：「海邊的紅色燈塔，裡面有海豚表演」'); return true; } },
      { text: '② 加一張照片', tap: true, side: photo ? '已加一張' : '可以不加', does: async () => { const got = await pick().catch(() => { tell(UNREADABLE); return null; }); if (got) { photo = got; tell('照片加好了。'); } return Boolean(got); } },
      { text: '③ 送出', ...(busy ? { lacks: '送出中' } : !text ? { lacks: '先說想要什麼' } : mine.room <= 0 ? { lacks: '街區滿了' } : {}), does: send },
      { text: '我的街區', side: `${mine.list.filter(o => o.state === 'kept').length} 棟${lost ? `，有${lost > 1 ? ` ${lost} ` : '一'}棟沒蓋成` : ''}`, does: () => turn('mine') },
    ];
  };
  async function strings() {
    tell('找公開的字串…'); const got = await mine.players(); if (!got.ok) { tell(got.why); return false; }
    people = [...got.list].reverse(); peopleAt = 0; page = 'strings'; line = ''; changed(); return true;
  }
  async function browse(given, back = 'mine', aloud = false) {
    tell(given ? '找這個字串的房子…' : '找公開的房子…'); const got = await mine.browse(given);
    if (!got.ok) { failed(got.why, aloud); return false; }
    found = { title: given ? `${shown(stringOf(given) || given)} 的房子` : '公開的房子', list: [...got.list].reverse(), at: 0, back }; page = 'browse'; line = ''; seeHouses(0); changed();
    return true;
  }
  function seeHouses(n) { const at = found; at.at = n; for (const o of at.list.slice(n, n + PAGE)) if (!o.asked) { o.asked = true; mine.look(o.id).then(url => { if (url && found === at) { o.picture = url; changed(); } }); } } // pictures come as they come
  async function send(aloud = false) {
    if (busy || !text) return false; busy = true; tell('送出中…');
    const done = await mine.ask({ text, photo }); busy = false;
    if (done.ok) { text = ''; photo = null; onRuntime('company', { phase: 'sent' }); tell('收到了！蓋好會出現在「我的街區」，關掉 App 也沒關係。'); } else failed(done.why, aloud); return done.ok;
  }
  return {
    get view() { return { doing: mine.closed ? '建築公司' : '蓋一棟自己的房子', ask: mine.closed ? mine.closed : page === 'strings' ? `公開的字串：按一個看他的房子${nth(peopleAt)}` : page === 'browse' ? found.title + nth(found.at) : page === 'ids' ? '複製哪一棟的 ID？' : page === 'remove' ? '要移走哪一棟？' : page === 'redo' ? '要重做哪一棟？' : page !== 'mine' ? '想蓋什麼樣的房子？' : mine.list.length ? '我的街區' : '我的街區還沒有房子：回上一頁說說想要的房子，或看看別人的房子', note: mine.closed ? '' : `還可以蓋 ${Math.max(0, mine.room)} 棟`, warning: line, meters: [], ...(!mine.closed && (hears() ? !['id', 'pair'].includes(listening) : page === 'main') ? { wish: true } : {}) /* what is said now is of the house (devices/language/en/hear.js) */, ...(hears() ? { write: listening === 'id' ? '例如：637502eb60b8d988' : listening === 'pair' ? '例如：482913' : '例如：海邊的紅色燈塔' } : {}), options: options().map(({ does, ...o }, index) => ({ index, ...o })) }; },
    async choose(i) { return (await options()[i]?.does()) || false; },
    chooseById: async () => false,
    /** What was said in the room: the description, while it is listened for. → the answer, or null when it was not for this. */
    heard(said) {
      if (mine.closed) return null;
      const words = String(said || '').trim(), plain = understood(words).replace(/[\s，。！？、,.!?]|^[嗯呃喔]+(?=.)/g, '').replace(/(.)[耶啦喔哦欸囉呢]+$/, '$1'), on = hears() || (page === 'main' && !busy ? 'kept' : false); if (!on || !words) return null;
      if (on !== 'id' && on !== 'pair') {
        const redo = on === 'redo', asked = plain.length <= 14 && (!/的.{2,}$/.test(plain) || /^我.*(?:好了[嗎沒]|在哪裡?|多久|什麼時候[^的]*)$/.test(plain)) && ASKED.find(([is]) => is.test(plain)); // 「什麼都賣的雜貨店」 is a wish
        const meant = offer, sends = SENDS(plain); offer = '';
        if (meant && (YES.test(plain) || sends && /^(?:對|好|是|要|可以)/.test(plain))) { text = `${text}；改成${meant}`.slice(0, 500); tell(''); if (!sends) return `好，加上了：「改成${cut(meant)}」。要送出就說「送出」。`; }
        if (redo && CANCEL.test(plain)) { redoing = null; turn('redo'); return '好，不改。'; }
        if (LEAVES.test(plain)) return '要離開就說「回地圖」。';
        if (asked) return typeof asked[1] === 'function' ? asked[1]() : asked[1];
        if (ANEW.test(plain) && !redo) { text = ''; listening = false; tell(''); return '好，重新說。想蓋什麼樣的房子？'; }
        if (BARE.test(plain) && !redo) return text ? kept() : '好，想蓋什麼樣的房子？先說說看。';
        if (sends) { if (redo) return '請先說要怎麼改。'; if (!text) return '先說想要什麼樣的房子。'; listening = false; void send(true); return '好。'; }
        if (PHOTO.test(plain)) { if (redo) return '重做不用照片，請說要怎麼改。'; const tap = needsTap('加一張照片'); if (!tap) void options()[1].does(); return tap || '好。'; }
        if (THINKING.test(plain) || CANCEL.test(plain)) return text && !redo ? kept() : '好，不急，想好了再說。';
        if (CHAT.test(plain)) return redo ? '請先說要怎麼改。' : text ? kept() : '想蓋什麼樣的房子？先說說看。';
        if (on === 'kept') { if (!ADDS.test(plain) && !MORE.test(words)) { if (plain.length < 3 || /送出|不.{0,2}蓋/.test(plain)) return kept(); offer = words.slice(0, 500); return `要改成「${cut(words)}」嗎？要就說「對」。`; } text = `${text}；${words}`.slice(0, 500); tell(''); return `好，加上了：「${cut(words)}」。要送出就說「送出」。`; }
      }
      if (listening === 'id') { listening = false; void browse(said, 'mine', true); return '好，我去主機找。'; }
      if (listening === 'redo') { const one = redoing; listening = false; redoing = null; tell('送出中…');
        void mine.redo(one.id, { text: said }).then(got => { if (got.ok) { onRuntime('company', { phase: 'redo' }); page = 'mine'; tell(`收到了！「${one.name || '這一棟'}」重做好會自動換成新的，舊的先留著。`); } else failed(got.why, true); });
        return '好，我送去重做。'; }
      if (listening === 'pair') { listening = false; void mine.pair(said).then(got => { if (got.why) failed(got.why, true); }); return '好，綁定中，好了會重新開始。'; }
      return note(words); },
    tell: t => { if (!busy) tell(t); },
    enter() { turn('main'); if (mine.closed) { say(mine.closed); return; } say(text ? `你上次說的是「${cut(text)}」。要送出就說「送出」，要改就說「改成…」。` : '想蓋什麼樣的房子？先說說看。'); mine.watch(); mine.myName?.().then(n => { if (n && n !== named) { named = n; changed(); } }); },
    people: async () => ({ me: '', others: [] }),
  };
}
