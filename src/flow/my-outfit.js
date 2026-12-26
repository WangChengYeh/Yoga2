// 流程層・我的造型 (docs/MODULES.md; the person, 2026-12-18: 「全自動、從人上傳圖片到生成新的GLB給他」, src/outfits/README.md 「客製化」): the player
// saves the coach's picture, has an AI of their own dress it anew, sends that one picture to our host under an ID made here (64 random bits, kept
// on this device only), and when the host has made the GLB (minutes) it is fetched by that ID and becomes the coach. This module owns that job:
// what was sent, how far it is, taking the result. Changing the coach is coach-glb.js's.
import { COACHES, coachFile, MINE } from '../coach/model/coaches.js?v=0.20.105';
import { net as theNet } from '../devices/net/index.js?v=0.20.105';
import { createHost } from '../devices/net/host.js?v=0.20.105';
import { pickPicture, UNREADABLE } from '../devices/display/pick-picture.js?v=0.20.105';
import { saveFile, savedMessage } from '../devices/platform/save-file.js?v=0.20.105';
import { createCoachSwitch } from '../coach/model/coach-glb.js?v=0.20.105';
import { stringOf, playerId, refused } from '../devices/net/player.js?v=0.20.105';

// MADE_KEY: every one made for this device, newest first (issue 1118: 「我有做GLB怎麼沒得選」), to be chosen again; the host keeps each by its ID.
export const MY_OUTFIT_KEY = 'yoga2.my-outfit.v1', MADE_KEY = 'yoga2.my-outfits.v1', REMOVED_KEY = 'yoga2.my-outfits-removed.v1', PICTURES_KEY = 'yoga2.outfit-pictures.v1', MOST = 40, EVERY = 15000;
const LATER_ON = '新造型做好了，這一段結束就換上。';
const NOT_KEPT = '造型做好了，但是這台裝置存不下或打不開。清出一點空間，再從「我的造型」按那一套。';
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');

/** base(): the id of the coach the person has now (luna, orange, man; of a coach of their own making, the one it was made of). */
// free(): a moment when the page may start again (not in a lesson, a show or a level, except the Cosplay 館): putting the new coach on starts the page again.
export function createMyOutfit({ clothes = null /* coach/model/clothes.js */, free = () => true, base = () => 'luna', host = createHost(), net = theNet, pick = pickPicture, save = saveFile, change = createCoachSwitch(), storage = globalThis.localStorage, id = newId, later = setTimeout, player = playerId,
  changed = () => {}, onRuntime = () => {}, onFailure = () => {} } = {}) {
  const read = () => { try { return JSON.parse(storage?.getItem(MY_OUTFIT_KEY)) || {}; } catch { return {}; } };
  let kept = read(), line = '', busy = false, watching = false, gone = false, away = false, came = null /* { id, glb }: here, and waits for a free moment */; // kept: { id, coach, state: 'sent' | 'failed', why }, or the one worn: { base, id, state: 'worn', next (one still being made: { id, coach }) }
  const keep = next => { kept = next; try { storage?.setItem(MY_OUTFIT_KEY, JSON.stringify(kept)); } catch { /* until the page closes */ } };
  const job = () => (kept.state === 'sent' ? { id: kept.id, coach: kept.coach } : kept.next || null); // the one the host is making
  const ID = /^[0-9a-f]{16}$/, readMade = () => { try { const l = JSON.parse(storage?.getItem(MADE_KEY)); return Array.isArray(l) ? l.filter(o => ID.test(o?.id || '')) : []; } catch { return []; } };
  let made = readMade();
  // Taken off the list (issue 1146, 「不滿意的要移除」): never listed again here, even when the host still has it under this string.
  const readList = key => { try { const l = JSON.parse(storage?.getItem(key)); return l && typeof l === 'object' ? l : null; } catch { return null; } };
  let removed = new Set(Array.isArray(readList(REMOVED_KEY)) ? readList(REMOVED_KEY) : []);
  made = made.filter(o => !removed.has(o.id));
  // Each one's small picture (issue 1147, 「造型要給小圖」): drawn by the host once, fetched one at a time, kept here as a data URL.
  let pictures = readList(PICTURES_KEY) || {}, fetching = false; const wanted = [];
  // Kept on the device: one's own. Another person's (看別人的造型) are here until the page closes.
  const keepPictures = () => { const live = new Set(made.map(o => o.id)); try { storage?.setItem(PICTURES_KEY, JSON.stringify(Object.fromEntries(Object.entries(pictures).filter(([k]) => live.has(k))))); } catch { /* until the page closes */ } };
  const toUrl = bytes => { let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return `data:image/jpeg;base64,${btoa(text)}`; };
  async function fetchPictures() {
    if (fetching) return; fetching = true;
    try { while (wanted.length) { const one = wanted[0]; try { pictures[one] = toUrl(await host.take(`/api/outfit/${one}/thumb.jpg`)); keepPictures(); changed(); } catch { pictures[one] = ''; } wanted.shift(); } } finally { fetching = false; }
  }
  const picture = one => { if (one in pictures) return pictures[one] || undefined; if (!wanted.includes(one)) { wanted.push(one); void fetchPictures(); } return undefined; };
  const keepMade = next => { made = next.slice(0, MOST); try { storage?.setItem(MADE_KEY, JSON.stringify(made)); } catch { /* until the page closes */ } };
  const remember = (id, coach, other = false) => { if (ID.test(id || '') && !made.some(o => o.id === id)) keepMade([{ id, coach, at: Date.now(), ...(other ? { claimed: 'other' } : {}) }, ...made]); };
  if (kept.state === 'worn' && !removed.has(kept.id)) remember(kept.id, kept.base); // one worn before there was a list
  const tell = text => { line = text; changed(); };
  const who = () => COACHES.find(c => c.id === base()) || COACHES[0];
  // One made for this device, from the host by its ID, becomes the coach: the new one when it is made, or one chosen again (issue 1118).
  async function wear(id, coach, what = '新造型做好了，下載中', other = false, byItself = false) {
    const c = COACHES.find(x => x.id === coach) || who(); if (came?.id !== id) tell(`${what}…`);
    const glb = came?.id === id ? came.glb : await host.take(`/api/outfit/${id}/coach.glb`, { onProgress: ({ got, total }) => tell(`${what}… ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ''} MB`) });
    came = null; if (byItself && !free()) { came = { id, glb }; tell(LATER_ON); return false; } // a lesson was begun while it came: she was taken off the mat in the middle of it
    // Taken again after it was taken off the list: on the list again.
    if (removed.delete(id)) try { storage?.setItem(REMOVED_KEY, JSON.stringify([...removed])); } catch { /* until the page closes */ }
    remember(id, c.id, other); tell('換上造型，馬上就好…'); let stays;
    try { stays = await change.use(glb, `${c.name}${MINE}`, { before: () => clothes?.forget(`${c.name}${MINE}`), waits: tell }); } catch (error) { throw Object.assign(new Error(error?.message || String(error)), { notKept: true }); } // it came, but this device could not keep it
    const next = job(); keep({ base: c.id, id, state: 'worn', ...(next && next.id !== id ? { next } : {}) }); gone = !stays; onRuntime('my-outfit', { phase: 'worn', code: c.id }); // worn only once it is on her
    if (stays) tell('換上造型了。'); // the new clothes are seen, not those chosen before; the page stays (issue 1107)
  }
  /** The one being made came to nothing: why. What is worn stays worn. */
  const lost = why => { keep(kept.state === 'worn' ? { base: kept.base, id: kept.id, state: 'worn' } : { ...kept, state: 'failed', why }); tell(kept.state === 'worn' ? why : ''); };
  /** How far it is; takes it when it is made. True: something changed. */
  async function look() {
    const one = job(); if (!one || busy || gone) return false; busy = true;
    try {
      const { status, data } = await host.ask(`/api/outfit/${one.id}`); away = false;
      if (data.state === 'done') { if (!free()) { tell(LATER_ON); return false; } return await wear(one.id, one.coach, undefined, false, true) !== false; }
      if (data.state === 'failed' || status === 404) { lost(data.why || '主機沒有收到這張圖，請再傳一次。'); onRuntime('my-outfit', { phase: 'failed', code: one.coach }); return true; }
      tell(data.state === 'working' ? '主機正在做你的新造型…' : data.ahead ? `排隊中，前面還有 ${data.ahead} 位。` : '排隊中…'); return false;
    } catch (error) { if (!away || error?.notKept) onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'look', error }); away = true; /* asked every 15 s: said once, not until the log holds nothing else */ if (error?.notKept) { lost(NOT_KEPT); return true; } tell('現在連不到主機，等一下會再看。'); return false; } finally { busy = false; }
  }
  // Made before the host knew owners (issue 1087): told once that they are this player's, so they list under its string. 409: another's.
  let claiming = false;
  async function claim() {
    if (claiming) return; claiming = true;
    for (const o of made.filter(m => !m.claimed)) { try { const { status } = await host.send(`/api/outfit/${o.id}/claim`, '', {}); if (status === 200 || status === 409 || status === 404) keepMade(made.map(m => (m.id === o.id ? { ...m, claimed: status === 200 || 'other' } : m))); } catch { claiming = false; return; } }
    // Those the host has under this player's string (and its name: the person, 「我的造型？cywang」), made on another phone or before the list.
    try {
      const me = player(); if (!ID.test(me || '')) return; const { status, data } = await host.ask(`/api/player/${me}/outfits`); if (status !== 200 || !Array.isArray(data)) { claiming = false; return; }
      const more = data.filter(o => ID.test(o?.id || '') && !removed.has(o.id) && !made.some(m => m.id === o.id)).reverse().map(o => ({ id: o.id, coach: COACHES.some(c => c.id === o.coach) ? o.coach : 'luna', claimed: true }));
      if (more.length) { keepMade([...made, ...more]); changed(); }
    } catch { claiming = false; /* next time in the room */ }
  }
  function watch(list = true /* false: only one being made is looked for; nobody chose 我的造型 yet, and nothing of theirs goes to the host (privacy.html) */) { if (list) void claim(); if (watching) return; watching = true; const again = async () => { if (!job() || gone || !watching) { watching = false; return; } await look(); later(again, EVERY); }; later(again, 0); }
  return {
    get view() { return { state: gone ? 'worn' : job() ? 'sent' : kept.state || 'none', line: line || (kept.state === 'failed' ? kept.why : job() ? '已經送出，主機做好就會自動換上（約幾分鐘）。' : ''), coach: who().name }; },
    /** The coach this one was made of, for a coach of the person's own making. */
    get base() { return kept.state === 'worn' ? kept.base : null; },
    /** Step 1: the coach's picture, to take to an AI. */
    async reference() {
      const c = who();
      try { const blob = new Blob([await net.get(coachFile(`${c.id}-ref.jpg`), { what: 'Picture' })], { type: 'image/jpeg' }), result = await save(blob, `yoga2-${c.id}.jpg`, { share: true }); tell(savedMessage(result, '參考圖') || '參考圖在「下載」裡。請 AI 幫這個人換衣服，姿勢和背景不要變，再回來上傳。'); onRuntime('my-outfit', { phase: 'reference', code: c.id }); return true; }
      catch (error) { onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'reference', error }); tell('參考圖沒有存成，網路好一點再試一次。'); return false; }
    },
    /** Step 2 (from a tap): choose the new picture and send it. */
    async upload() {
      if (busy || gone) return false; if (job()) { tell('上一張還在做，做好會自動換上。'); return false; } busy = true;
      try {
        const picture = await pick(); if (!picture) { tell(''); return false; }
        const c = who(), mine = id(); tell('上傳中…');
        const { status, data } = await host.send('/api/outfit', picture, { 'Content-Type': 'image/jpeg', 'X-Outfit-Id': mine, 'X-Outfit-Coach': c.id });
        if (status !== 202 && status !== 409 /* this ID was just made here: the host has it, only its first answer was lost */) { tell(status === 429 ? '現在太多人在做，晚一點再試。' : status === 413 ? '這張圖太大了，請換小一點的。' : data.why ? refused(data) : `主機沒有收下這張圖（${data.error || status}）。`); return false; }
        keep(kept.state === 'worn' ? { base: kept.base, id: kept.id, state: 'worn', next: { id: mine, coach: c.id } } : { id: mine, coach: c.id, state: 'sent', at: Date.now() }); tell('收到了！大約幾分鐘。可以先去玩，做好會自動換上。'); onRuntime('my-outfit', { phase: 'sent', code: c.id }); busy = false; watch(); return true;
      } catch (error) { if (error?.unreadable) { tell(UNREADABLE); return false; } onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'upload', error }); tell('沒有傳出去：主機現在連不到，晚一點再試。'); return false; } finally { busy = false; }
    },
    /** Those made for this device, newest first: { id, coach (its name), number, worn } (issue 1118). */
    get made() { const on = kept.state === 'worn' ? kept.id : null; return made.map((o, i) => ({ id: o.id, coach: (COACHES.find(c => c.id === o.coach) || COACHES[0]).name, number: made.length - i, worn: o.id === on, picture: picture(o.id) })); },
    /** Its small picture (a data URL), once the host has sent it; asked for when first wanted. */
    picture,
    /** Off this list for good (issue 1146); the host takes it off this string's list too. The GLB stays on the host. */
    async remove(id) {
      if (!made.some(m => m.id === id)) return false;
      removed.add(id); try { storage?.setItem(REMOVED_KEY, JSON.stringify([...removed])); } catch { /* until the page closes */ }
      keepMade(made.filter(m => m.id !== id)); keepPictures(); tell('拿掉了。'); onRuntime('my-outfit', { phase: 'removed', code: id.slice(0, 4) });
      try { await host.send(`/api/outfit/${id}/remove`, '', {}); } catch { /* it stays off this list; the host's list may still show it to friends */ }
      return true;
    },
    /** What a player string has made (issue 1087: 「輸入別人的 string 就可以拿他的東西」), oldest first. → { ok, list: [{ id, coach (its name), coachId }] } */
    async browse(given) {
      const one = stringOf(given); if (!one) return { ok: false, why: '這不是一個字串（16 個英文字母和數字，或一個名字）。', list: [] };
      try {
        const { status, data } = await host.ask(`/api/player/${one}/outfits`); if (status !== 200 || !Array.isArray(data)) return { ok: false, why: '主機沒有回答，晚一點再看。', list: [] };
        const list = data.filter(o => ID.test(o?.id || '')).map(o => { const c = COACHES.find(x => x.id === o.coach) || COACHES[0]; return { id: o.id, coach: c.name, coachId: c.id }; });
        return list.length ? { ok: true, list } : { ok: false, why: '這個字串還沒有做好的造型。', list };
      } catch (error) { onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'browse', error }); return { ok: false, why: '現在連不到主機，晚一點再看。', list: [] }; }
    },
    /** One of them again, or one of another's (coach: the coach it was made of), from a tap; it joins this device's list. */
    async again(id, coach) {
      const o = made.find(m => m.id === id) || (ID.test(id || '') && coach ? { id, coach, other: true } : null); if (!o || busy || gone) return false; busy = true;
      try { await wear(o.id, o.coach, o.other ? '拿這套造型中' : '拿回這套造型中', o.other); return true; }
      catch (error) {
        if (/HTTP 404/.test(error?.message || '')) { keepMade(made.filter(m => m.id !== id)); tell('主機上已經沒有這一套了。'); return false; }
        onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'again', error }); tell(error?.notKept ? NOT_KEPT : '這套造型沒有拿回來，網路好一點再試一次。'); return false;
      } finally { busy = false; }
    },
    look, watch,
    stop() { watching = false; },
  };
}
