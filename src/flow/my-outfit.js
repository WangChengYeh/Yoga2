// 流程層・我的造型 (docs/MODULES.md; the person, 2026-12-18: 「全自動、從人上傳圖片到生成新的GLB給他」, src/outfits/README.md 「客製化」): the player
// saves the coach's picture, has an AI of their own dress it anew, sends that one picture to our host under an ID made here (64 random bits, kept
// on this device only), and when the host has made the GLB (minutes) it is fetched by that ID and becomes the coach. This module owns that job:
// what was sent, how far it is, taking the result. Changing the coach is coach-glb.js's.
import { COACHES, coachFile, MINE } from '../coach/model/coaches.js?v=0.18.94';
import { net as theNet } from '../devices/net/index.js?v=0.18.94';
import { createHost } from '../devices/net/host.js?v=0.18.94';
import { pickPicture } from '../devices/display/pick-picture.js?v=0.18.94';
import { saveFile, savedMessage } from './save-file.js?v=0.18.94';
import { createCoachSwitch } from '../coach/model/coach-glb.js?v=0.18.94';

export const MY_OUTFIT_KEY = 'yoga2.my-outfit.v1', EVERY = 15000;
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');

/** base(): the id of the coach the person has now (luna, orange, man; of a coach of their own making, the one it was made of). */
// free(): a moment when the page may start again (not in a lesson, a show or a level, except the Cosplay 館): putting the new coach on starts the page again.
export function createMyOutfit({ clothes = null /* coach/model/clothes.js */, free = () => true, base = () => 'luna', host = createHost(), net = theNet, pick = pickPicture, save = saveFile, change = createCoachSwitch(), storage = globalThis.localStorage, id = newId, later = setTimeout,
  changed = () => {}, onRuntime = () => {}, onFailure = () => {} } = {}) {
  const read = () => { try { return JSON.parse(storage?.getItem(MY_OUTFIT_KEY)) || {}; } catch { return {}; } };
  let kept = read(), line = '', busy = false, watching = false, gone = false; // kept: { id, coach, state: 'sent' | 'failed', why }
  const keep = next => { kept = next; try { storage?.setItem(MY_OUTFIT_KEY, JSON.stringify(kept)); } catch { /* until the page closes */ } };
  const tell = text => { line = text; changed(); };
  const who = () => COACHES.find(c => c.id === base()) || COACHES[0];
  async function take() {
    const c = COACHES.find(x => x.id === kept.coach) || who(); tell(`新造型做好了，下載中…`);
    const glb = await host.take(`/api/outfit/${kept.id}/coach.glb`, { onProgress: ({ got, total }) => tell(`新造型做好了，下載中… ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ''} MB`) });
    keep({ base: c.id, id: kept.id, state: 'worn' }); gone = true; tell('換上新造型，馬上就好…'); onRuntime('my-outfit', { phase: 'worn', code: c.id });
    if (await change.use(glb, `${c.name}${MINE}`, { before: () => clothes?.forget() })) { gone = false; tell('換上新造型了。'); } // the new clothes are seen, not those chosen before; the page stays (issue 1107)
  }
  /** How far it is; takes it when it is made. True: something changed. */
  async function look() {
    if (kept.state !== 'sent' || busy || gone) return false; busy = true;
    try {
      const { status, data } = await host.ask(`/api/outfit/${kept.id}`);
      if (data.state === 'done') { if (!free()) { tell('新造型做好了，這一段結束就換上。'); return false; } await take(); return true; }
      if (data.state === 'failed' || status === 404) { keep({ ...kept, state: 'failed', why: data.why || '主機沒有收到這張圖，請再傳一次。' }); tell(''); onRuntime('my-outfit', { phase: 'failed', code: kept.coach }); return true; }
      tell(data.state === 'working' ? '主機正在做你的新造型…' : data.ahead ? `排隊中，前面還有 ${data.ahead} 位。` : '排隊中…'); return false;
    } catch (error) { onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'look', error }); tell('現在連不到主機，等一下會再看。'); return false; } finally { busy = false; }
  }
  function watch() { if (watching) return; watching = true; const again = async () => { if (kept.state !== 'sent' || gone || !watching) { watching = false; return; } await look(); later(again, EVERY); }; later(again, 0); }
  return {
    get view() { return { state: gone ? 'worn' : kept.state || 'none', line: line || (kept.state === 'failed' ? kept.why : kept.state === 'sent' ? '已經送出，主機做好就會自動換上（約幾分鐘）。' : ''), coach: who().name }; },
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
      if (busy || gone) return false; if (kept.state === 'sent') { tell('上一張還在做，做好會自動換上。'); return false; } busy = true;
      try {
        const picture = await pick(); if (!picture) { tell(''); return false; }
        const c = who(), mine = id(); tell('上傳中…');
        const { status, data } = await host.send('/api/outfit', picture, { 'Content-Type': 'image/jpeg', 'X-Outfit-Id': mine, 'X-Outfit-Coach': c.id });
        if (status !== 202) { tell(status === 429 ? '現在太多人在做，晚一點再試。' : status === 413 ? '這張圖太大了，請換小一點的。' : `主機沒有收下這張圖（${data.error || status}）。`); return false; }
        keep({ id: mine, coach: c.id, state: 'sent', at: Date.now() }); tell('收到了！大約幾分鐘。可以先去玩，做好會自動換上。'); onRuntime('my-outfit', { phase: 'sent', code: c.id }); busy = false; watch(); return true;
      } catch (error) { onFailure('levels', 'MY_OUTFIT_FAILED', { stage: 'upload', error }); tell('沒有傳出去：主機現在連不到，晚一點再試。'); return false; } finally { busy = false; }
    },
    look, watch,
    stop() { watching = false; },
  };
}
