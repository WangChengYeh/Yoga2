// 流程層・寵物店 (issue 1220, the person: 「第四個是寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」): the player's own pets and
// which one walks with her. A photo of one's own pet goes to our host under an ID made here (64 random bits, kept on this device); the
// host reads it (a cat or a dog, and its colours: report-server/pets.py) and the app draws that animal with the town's own kit
// (show-kit/kitten.js), so nothing is downloaded but a few numbers. The town's own cats and a dog can be taken along too, or none.
// This module owns that: what was sent, how far each is, which one is along (coach/roam/pet-follow.js walks it).
import { createHost } from '../devices/net/host.js?v=0.20.118';

export const MY_PETS_KEY = 'yoga2.my-pets.v1', EVERY = 15000, MOST = 4;
/** The town's own, to take along without a photo. */
export const TOWN_PETS = Object.freeze([
  { id: 'town:orange', name: '橘貓', pet: { kind: 'cat', look: 'orange' } },
  { id: 'town:black', name: '黑貓', pet: { kind: 'cat', look: 'black' } },
  { id: 'town:grey', name: '灰貓', pet: { kind: 'cat', look: 'grey' } },
  { id: 'town:shiba', name: '柴犬', pet: { kind: 'dog', look: { fur: 0xd98c4a, dark: 0xa8612e, light: 0xfaf0e0 } } },
]);
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const HEX = /^[0-9a-f]{16}$/, colour = v => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : undefined);
/** What the host says the animal is → { kind, look } the kit draws, or null when it is not one. */
export function petOf(data) {
  if (!data || !['cat', 'dog'].includes(data.kind)) return null;
  const look = {}; for (const k of ['fur', 'dark', 'light', 'eye']) { const c = colour(data[k]); if (c !== undefined) look[k] = c; }
  return { kind: data.kind, look: Object.keys(look).length ? look : data.kind === 'dog' ? TOWN_PETS[3].pet.look : 'orange' };
}

/** custom: false where no pet is made from a photo (custom.js): the town's cats and dogs only, the host never asked. */
export function createMyPets({ custom = true, host = createHost(), storage = globalThis.localStorage, id = newId, later = setTimeout, changed = () => {}, along: onAlong = () => {}, onRuntime = () => {}, onFailure = () => {} } = {}) {
  const read = () => { try { const v = JSON.parse(storage?.getItem(MY_PETS_KEY)); return v && Array.isArray(v.list) ? v : null; } catch { return null; } };
  let { list, with: chosen } = read() || { list: [], with: null }, watching = false, away = false;
  if (!custom) { list = []; if (chosen && !TOWN_PETS.some(t => t.id === chosen)) chosen = null; } // list: [{ id, state: 'sent' | 'kept' | 'failed', pet?, name, why?, at, comes? }]
  if (!chosen && !list.some(o => o.comes)) { const sent = list.filter(o => o.state === 'sent').at(-1); if (sent && sent.comes === undefined) sent.comes = true; } // sent before the list said which one comes
  const keep = () => { try { storage?.setItem(MY_PETS_KEY, JSON.stringify({ list, with: chosen })); } catch { /* until the page closes */ } changed(); };
  const stay = () => list.forEach(o => { o.comes = false; }); // comes: the one sent last, until the person chooses another
  const petNow = () => (chosen ? TOWN_PETS.find(t => t.id === chosen)?.pet || list.find(o => o.id === chosen && o.state === 'kept')?.pet || null : null);
  async function look(one) {
    try {
      const { status, data } = await host.ask(`/api/pet/${one.id}`); away = false;
      if (status === 404) { Object.assign(one, { state: 'failed', why: '主機沒有這張照片的紀錄，請再送一次。' }); return keep(); }
      if (data.state === 'failed') { Object.assign(one, { state: 'failed', why: data.why || '這張照片看不出是貓還是狗。' }); return keep(); }
      const pet = data.state === 'done' ? petOf(data.pet) : null; if (!pet) return;
      Object.assign(one, { state: 'kept', pet }); onRuntime('my-pet', { phase: 'kept', kind: pet.kind });
      if (chosen === one.id || one.comes) { chosen = one.id; onAlong(pet); } // a new one comes along at once: that is what it was sent for
      delete one.comes;
      keep();
    } catch (error) { if (!away) onFailure('levels', 'MY_PET_FAILED', { stage: 'look', error }); away = true; /* asked every 15 s: said once */ }
  }
  return {
    get custom() { return custom; },
    get list() { return list.map(o => ({ ...o })); },
    get town() { return TOWN_PETS.map(t => ({ ...t })); },
    /** The one along: its id ('town:…' or a photo's), or null. */
    get with() { return chosen; },
    /** What walks with her: { kind, look } or null. */
    get pet() { return petNow(); },
    get room() { return MOST - list.filter(o => o.state !== 'failed').length; },
    /** A photo of one's own pet (a Blob). → { ok, why? } */
    async ask(photo, name = '') {
      if (!custom) return { ok: false, why: '這裡帶小鎮的貓狗。' };
      if (!photo) return { ok: false, why: '先選一張寵物的照片。' };
      if (this.room <= 0) return { ok: false, why: `最多 ${MOST} 隻，先放走一隻再送。` };
      const mine = id();
      try {
        const { status, data } = await host.send('/api/pet', photo, { 'Content-Type': photo.type || 'image/jpeg', 'X-Pet-Id': mine });
        if (status !== 202 && status !== 409 /* this ID was just made here: the host has it, only its first answer was lost */) return { ok: false, why: status === 429 ? '現在太多人在送，晚一點再試。' : status === 413 ? '照片太大了，換一張小一點的。' : status === 415 ? '照片請用 JPG 或 PNG。' : `主機沒有收下（${data.error || status}）。` };
      } catch (error) { onFailure('levels', 'MY_PET_FAILED', { stage: 'ask', error }); return { ok: false, why: '現在連不到主機，晚一點再送。' }; }
      stay(); list.push({ id: mine, state: 'sent', comes: true, name: String(name || '').trim().slice(0, 8) || `寵物 ${list.length + 1}`, at: Date.now() }); keep(); onRuntime('my-pet', { phase: 'sent' }); this.watch(); return { ok: true };
    },
    /** Take one along: a town pet's id, one's own kept one's id, or null for none. → true when it is so. */
    bring(which) {
      if (which && !TOWN_PETS.some(t => t.id === which) && !list.some(o => o.id === which && o.state === 'kept')) return false;
      stay(); chosen = which || null; keep(); onAlong(petNow()); onRuntime('my-pet', { phase: 'along', which: chosen ? (chosen.startsWith('town:') ? chosen : 'own') : 'none' }); return true;
    },
    /** Let one go: off this device. */
    remove(gone) { list = list.filter(o => o.id !== gone); if (chosen === gone) { chosen = null; onAlong(null); } keep(); },
    watch() { if (!custom || watching) return; watching = true; const again = async () => { for (const one of list.filter(o => o.state === 'sent' && HEX.test(o.id))) await look(one); if (list.some(o => o.state === 'sent')) later(again, EVERY); else watching = false; }; later(again, 0); },
  };
}
