// 流程層・我的街區 (docs/MODULES.md; issue 1007 建築公司; the person, 2026-12-18: 「客人講幾句話…做一個building, 弄成zip, 放入app 內」「每個人一個
// block,16個building」「就是變成一個issue, 你要收issue, 建building, 跟GLB 一樣放Google drive」): the player describes a building (and may add a
// photo); it goes to our host under an ID made here (64 random bits, kept on this device). The host files an issue that carries only the ID;
// Claude builds it, packs it and puts it on our Drive; it is fetched by that ID, kept on the device and put in the player's own block. This
// module owns that: what was asked, how far each is, taking it, and adding what is kept to the town at the start (town-registry.js).
import { createHost } from '../devices/net/host.js?v=0.20.102';
import { readZip, importBundle, createBundleStore } from '../devices/code/bundle.js?v=0.20.102';
import { checkSigned, NOT_SIGNED } from '../devices/code/signed.js?v=0.20.102';
import { addOwn, MINE } from './town-registry.js?v=0.20.102';
import { playerId, usePlayer, stringOf, refused } from '../devices/net/player.js?v=0.20.102';
import { noCustom } from './custom.js?v=0.20.102';

// A string: a device's (16 hex) or a maker's name given by Claude (「gkmike 就是string」). → the string, or ''.
export { stringOf }; // the one rule is player.js's
export const MY_BUILDINGS_KEY = 'yoga2.my-buildings.v1', EVERY = 30000, KEPT_EVERY = 5 * 60000, MOST_WORDS = 500;
const NOT_KEPT = '房子蓋好了，但是這個瀏覽器存不下（空間不夠，或不讓網頁存東西）。清出一點空間，再從「我的街區」按那一棟。', NEW_NOT_KEPT = '新的做好了，但是這個瀏覽器存不下，原來的還在。清出一點空間，再重做一次。';
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
/** Six digits as typed or as the ears write them: 「482 913」, 「四八二九一三」, full width. */
const sixDigits = given => String(given || '').normalize('NFKC').replace(/[零〇一二兩三四五六七八九]/g, d => '零一二三四五六七八九'.indexOf({ 〇: '零', 兩: '二' }[d] || d)).replace(/[\s,，、.-]/g, '').match(/[0-9]{6}/)?.[0];
const base64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

/** A building's zip → its four modules' defaults { level, building, venue, show }. */
async function unpackBuilding(bytes) {
  const files = await readZip(bytes), manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json'))), mods = await importBundle(files), def = name => (name ? mods.get(name)?.default : null);
  return { level: def(manifest.level), building: def(manifest.building), venue: def(manifest.venue), show: def(manifest.show) };
}
/** free(): a moment when the page may start again (a new building is in the town after a start). */
/** Why this kind of app takes no player's building, in words for the player; '' where it does (custom.js: the iPhone app).
 *  There none is asked for, made again, taken, listed, looked for, or put in the town from what the device kept. The words
 *  name no other platform (App Store review 2.3.10). */
export const closedOn = app => (noCustom(app) ? '新的房子會跟著 App 更新一起出現在小鎮裡。' : '');
export function createMyBuildings({ closed = '', host = createHost(), store = createBundleStore(), storage = globalThis.localStorage, id = newId, free = () => true, inRoom = () => false /* the person is in a room, where words are on the screen */, reload = () => globalThis.location?.reload(),
  later = setTimeout, slowly = fn => { const t = setInterval(fn, KEPT_EVERY); t?.unref?.(); return t; }, add = addOwn, unpack = unpackBuilding, check = async (bytes, id) => checkSigned(await readZip(bytes), id) /* ours, and as we packed it (issue 2080) */, grown = () => {}, me = playerId, use = usePlayer, changed = () => {}, onRuntime = () => {}, onFailure = () => {} } = {}) {
  const read = () => { try { const v = JSON.parse(storage?.getItem(MY_BUILDINGS_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  // Each one has a lot of its own in the block, kept for good (the person: 「新房子就是選一個空地蓋」, chose 「自動挑空地，已蓋好的不動」):
  // a new one takes the first empty lot; one taken away leaves its lot empty; one that failed holds none. Those from before
  // there were lots get them in the order they had, so nothing moves.
  const placed = () => { for (const o of list) if (o.state === 'failed') delete o.lot; const used = new Set(list.map(o => o.lot)); for (const o of list) if (o.state !== 'failed' && !Number.isInteger(o.lot)) { let n = 0; while (used.has(n)) n++; o.lot = n; used.add(n); } };
  let list = read(), busy = false, watching = false, ready = false, settling = false, slow = null; // list: [{ id, state: 'sent' | 'building' | 'kept' | 'failed', lot, name?, why?, at, redo? (being made again), unkept? (failed only because this device could not keep it) }]
  const unkept = new Set(); // `id:version` this device could not keep: its zip is not fetched again until the person asks for it (anew()), or the next start
  const anew = id => { for (const key of unkept) if (key.startsWith(`${id}:`)) unkept.delete(key); }; // there may be room now
  placed();
  const keep = () => { placed(); try { storage?.setItem(MY_BUILDINGS_KEY, JSON.stringify(list)); } catch { /* until the page closes */ } changed(); };
  const set = (one, change) => { Object.assign(one, change); keep(); };
  /** Its code from the device, into the town. → true: it stands there now. */
  async function bring(one, got = null) {
    try {
      const bytes = got || await store.get(one.id); if (!bytes) { set(one, { state: 'sent' }); return false; }
      await check(bytes, one.id); return add({ ...await unpack(bytes), lot: one.lot });
    } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'restore', error });
      if (error?.code === 'NOT_SIGNED') set(one, { state: 'sent', version: undefined }); // kept from before there were signatures, or changed here: taken again from the host, which has it signed
      return false; }
  }
  async function look(one) {
    try {
      const { status, data } = await host.ask(`/api/building/${one.id}`);
      // One already kept here needs nothing of the host's to stand: a host without its record takes no house away.
      if (status === 404) { if (one.state !== 'kept') set(one, { state: 'failed', why: '主機沒有這一棟的紀錄，請再送一次。' }); else if (one.redo) set(one, { redo: false, why: '重做沒有成功，原來的還在。' }); return; }
      // One standing in the town stays standing while it is made again (issue 1241: 「要可以重做、然後更新」): only a new version replaces it.
      if (one.state === 'kept' && data.state !== 'done') { if (data.state === 'failed' && one.redo) set(one, { redo: false, why: data.why || '重做沒有成功，原來的還在。' }); return; }
      if (data.state === 'failed') return set(one, { state: 'failed', why: data.why || '這一棟沒有蓋成。' });
      const made = data.state === 'done' || Boolean(data.version); // a version: made before, and being made again (its zip is there meanwhile)
      if (!made && data.state === 'building' && one.state !== 'building') set(one, { state: 'building' });
      if (!made) return;
      // Done with the version already here, while it was to be made again: that was refused, and why comes with it.
      if (one.state === 'kept' && data.version === one.version) { if (one.redo) set(one, { redo: false, why: data.why || '重做沒有成功，原來的還在。' }); return; }
      if (unkept.has(`${one.id}:${data.version}`)) return;
      const zip = await host.take(`/api/building/${one.id}/building.zip`), was = one.state;
      // Not ours, or changed on the way: not run, not kept; the one standing here stays. Not fetched again until the person asks for it.
      try { await check(zip, one.id); } catch (error) {
        if (error?.code !== 'NOT_SIGNED') throw error;
        unkept.add(`${one.id}:${data.version}`); onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'signature', error });
        return set(one, was === 'kept' ? { redo: false, why: `${NOT_SIGNED}原來的還在。` } : { state: 'failed', name: data.name || one.name, why: NOT_SIGNED });
      }
      // It came, but this device cannot keep it (full, or a browser that blocks storage): said once, not fetched again every half minute.
      try { await store.put(one.id, zip); } catch (error) {
        unkept.add(`${one.id}:${data.version}`); onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'keep', error });
        return set(one, was === 'kept' ? (one.redo ? { redo: false, why: NEW_NOT_KEPT } : {}) : { state: 'failed', name: data.name || one.name, unkept: true, why: NOT_KEPT });
      }
      set(one, { state: 'kept', name: data.name || one.name, version: data.version, redo: false, why: undefined, unkept: undefined }); onRuntime('my-building', { phase: 'kept', code: one.id.slice(0, 4) });
      // A new one goes into the town where she is (issue 1104: she stays, and the next tap walks her there); a new version of
      // one already standing there needs a start, at a free moment.
      if (was !== 'kept' && await bring(one, zip)) grown(); else ready = true;
    } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'look', error }); }
  }
  /** The IDs a player string has made; none when the host does not say (they come by ID later). */
  const madeBy = async player => { try { const { status, data } = await host.ask(`/api/player/${player}/buildings`); return status === 200 && Array.isArray(data) ? data.map(o => o?.id || '').filter(one => /^[0-9a-f]{16}$/.test(one)) : []; } catch { return []; } };
  // Kept ones too, once at each start (issue 1076: Claude changed a kept one; the device had kept the first version for ever).
  // Asked for before there were owners (issue 1084): the host is told they are this player's, once, so they list under its string.
  async function claim() {
    for (const one of list.filter(o => o.state === 'kept' && o.from !== 'other' && !o.claimed)) {
      try { const { status } = await host.send(`/api/building/${one.id}/claim`, '', {}); if (status === 200 || status === 409) set(one, { claimed: status === 200 ? true : 'other' }); } catch { /* next start */ }
    }
  }
  // The town as it is now needs a start: at the first free moment, and out of the rooms, where words are on the screen or being typed.
  function settle() {
    if (!ready || settling) return; if (free() && !inRoom()) { ready = false; reload(); return; }
    settling = true; later(() => { settling = false; settle(); }, 2000);
  }
  async function round(kept = false) {
    if (busy) return; busy = true;
    try { if (kept) await claim(); for (const one of list.filter(o => o.state === 'sent' || o.state === 'building' || (kept && o.state === 'kept') || o.redo)) await look(one); } finally { busy = false; }
    settle(); // a new one stands in the town after a start; never in a lesson or a show
  }
  return {
    /** '' or why this device takes no player's building (closedOn). */
    get closed() { return closed; },
    get list() { return closed ? [] : list.map(o => ({ ...o })); },
    get room() { return MINE.most - list.filter(o => o.state !== 'failed').length; },
    /** Make one of one's own again with new words (issue 1241: 「要可以重做、然後更新」): the old one stands until the new one is packed,
     *  then it is taken like any new version (at a free moment). { text, photo?: Blob } → { ok, why? } */
    async redo(which, { text, photo = null } = {}) { if (closed) return { ok: false, why: closed };
      const one = list.find(o => o.id === which && o.state === 'kept'), words = String(text || '').trim().slice(0, MOST_WORDS);
      if (!one) return { ok: false, why: '只有在你街區裡的房子可以重做。' }; if (!words) return { ok: false, why: '先說說要怎麼改。' };
      try {
        const { status, data } = await host.send(`/api/building/${one.id}/redo`, JSON.stringify({ text: words, once: id() /* an answer lost on its way: sent again (host.js), and the host makes it once */, ...(photo ? { photo: await base64(photo) } : {}) }), { 'Content-Type': 'application/json' });
        if (status !== 202) return { ok: false, why: status === 403 ? (data.why ? refused(data) : '只有蓋這一棟的人可以重做。') : status === 429 ? '現在太多人在蓋，晚一點再送。' : status === 413 ? '照片太大了，換一張小一點的。' : `主機沒有收下（${data.error || status}）。` };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'redo', error }); return { ok: false, why: '現在連不到主機，晚一點再送。' }; }
      set(one, { redo: true, why: undefined }); onRuntime('my-building', { phase: 'redo', code: one.id.slice(0, 4) }); this.watch(); return { ok: true };
    },
    /** Ask for one: { text, photo?: Blob }. → { ok, why? } */
    async ask({ text, photo = null }) { if (closed) return { ok: false, why: closed };
      const words = String(text || '').trim().slice(0, MOST_WORDS); if (!words) return { ok: false, why: '先說說想要什麼樣的房子。' };
      if (this.room <= 0) return { ok: false, why: `你的街區已經有 ${MINE.most} 棟了。` };
      const mine = id();
      try {
        const { status, data } = await host.send('/api/building', JSON.stringify({ text: words, ...(photo ? { photo: await base64(photo) } : {}) }), { 'Content-Type': 'application/json', 'X-Building-Id': mine });
        if (status !== 202 && status !== 409 /* this ID was just made here: the host has it, only its first answer was lost */) return { ok: false, why: data.why ? refused(data) : status === 429 ? '現在太多人在蓋，晚一點再送。' : status === 413 ? '照片太大了，換一張小一點的。' : `主機沒有收下（${data.error || status}）。` };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'ask', error }); return { ok: false, why: '現在連不到主機，晚一點再送。' }; }
      list.push({ id: mine, state: 'sent', at: Date.now() }); keep(); onRuntime('my-building', { phase: 'sent', code: mine.slice(0, 4) }); this.watch(); return { ok: true };
    },
    /** Someone else's, by the ID they gave (issue 1075: 「別人造的(有ID就可加)」): looked up first, then kept like one's own. → { ok, why? } */
    async take(given) { if (closed) return { ok: false, why: closed };
      const one = String(given || '').toLowerCase().match(/[0-9a-f]{16}/)?.[0]; if (!one) return { ok: false, why: 'ID 是 16 個英文字母和數字，例如 637502eb60b8d988。' };
      if (list.some(o => o.id === one && o.state !== 'failed')) return { ok: false, why: '這一棟已經在你的街區了。' };
      if (this.room <= 0) return { ok: false, why: `你的街區已經有 ${MINE.most} 棟了。` };
      try {
        const { status, data } = await host.ask(`/api/building/${one}`);
        if (status === 404) return { ok: false, why: '這一棟已經不在了，不能加。' /* it stood in a list, and was taken away meanwhile: who tapped it gave no ID */ };
        if (data.state === 'failed') return { ok: false, why: '這一棟沒有蓋成，不能加。' };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'take', error }); return { ok: false, why: '現在連不到主機，晚一點再加。' }; }
      const own = await madeBy(me()); if (list.some(o => o.id === one && o.state !== 'failed')) return { ok: false, why: '這一棟已經在你的街區了。' }; // pressed twice
      anew(one); list = list.filter(o => o.id !== one); list.push({ id: one, state: 'sent', ...(own.includes(one) ? { claimed: true } : { from: 'other' }) /* one's own, back by its ID: it can be made again */, at: Date.now() }); keep(); onRuntime('my-building', { phase: 'taken', code: one.slice(0, 4) }); this.watch(); return { ok: true };
    },
    /** One that is made but did not fit on this device: fetched again, on the person's word (there may be room now). → { ok, why? } */
    again(which) {
      const one = list.find(o => o.id === which && o.state === 'failed' && o.unkept); if (closed || !one) return { ok: false, why: closed || '這一棟不能再拿。' };
      if (this.room <= 0) return { ok: false, why: `你的街區已經有 ${MINE.most} 棟了。` };
      anew(one.id); set(one, { state: 'sent', why: undefined, unkept: undefined }); this.watch(); return { ok: true };
    },
    /** This device's player string (issue 1084): given to a friend, it lists what is made here. */
    get me() { return me(); },
    /** What a string has (issue 1084): a player's made ones, or the one building with that ID; no string: the public list (issue 1075). → [{ id, name }] */
    async browse(given = '') { if (closed) return { ok: false, why: closed, list: [] };
      const one = stringOf(given);
      if (given && !one) return { ok: false, why: '字串是 16 個英文字母和數字（例如 637502eb60b8d988），或是一個名字（例如 gkmike）。', list: [] };
      try {
        const { status, data } = await host.ask(one ? `/api/player/${one}/buildings` : '/api/buildings/public');
        if (status === 200 && Array.isArray(data) && data.length) return { ok: true, list: data.filter(o => /^[0-9a-f]{16}$/.test(o?.id || '')).map(o => ({ id: o.id, name: String(o.name || '').slice(0, 24), ...(o.core ? { core: String(o.core) } : {}) })) };
        if (/^[0-9a-f]{16}$/.test(one)) { const it = await host.ask(`/api/building/${one}`); if (it.status === 200 && (it.data.state === 'done' || it.data.version)) return { ok: true, list: [{ id: one, name: String(it.data.name || '') }] }; }
        return { ok: false, why: one ? '這個字串還沒有蓋好的房子。' : '還沒有公開的房子。', list: [] };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'browse', error }); return { ok: false, why: '現在連不到主機，晚一點再看。', list: [] }; }
    },
    /** The name this device's string goes by, if one was given (「My string is cywang」), else ''. */
    async myName() { try { const { status, data } = await host.ask(`/api/player/${me()}/name`); return status === 200 && stringOf(data?.name) === data.name ? data.name : ''; } catch { return ''; } },
    /** The public strings (issue 1088): [{ id, count, names }], or { why } when there is none or no host. */
    /** A binding code for this device's string (「做「綁定碼」功能」): { ok, code, minutes } or { ok: false, why }. */
    async pairCode() { if (closed) return { ok: false, why: closed };
      try { const { status, data } = await host.send('/api/player/pair', '', {}); return status === 200 ? { ok: true, code: data.code, minutes: Math.round(data.seconds / 60) } : { ok: false, why: data?.why ? refused(data) : '主機沒有給碼，晚一點再試。' }; }
      catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'pair-code', error }); return { ok: false, why: '現在連不到主機，晚一點再試。' }; }
    },
    /** This device takes the string the code was for, brings that string's buildings in as its own, and starts again. */
    async pair(given) { if (closed) return { ok: false, why: closed };
      const code = sixDigits(given); if (!code) return { ok: false, why: '綁定碼是 6 個數字，在另一支手機的「綁定新手機」拿。' };
      let player;
      try {
        const { status, data } = await host.send(`/api/player/pair/${code}`, '', {});
        if (status === 404) return { ok: false, why: '這個綁定碼不對，或已經過期了（10 分鐘）。' }; if (status === 429) return { ok: false, why: '試太多次了，一小時後再試。' };
        player = data?.player; if (status !== 200 || !/^[0-9a-f]{16}$/.test(player || '')) return { ok: false, why: '主機沒有回答，晚一點再試。' };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'pair', error }); return { ok: false, why: '現在連不到主機，晚一點再試。' }; }
      const same = player === me(); if (!use(player)) return { ok: false, why: '這支手機存不了字串。' };
      // One's own by that string, though a friend's until now: they can be made again here.
      const own = await madeBy(player); for (const o of list) if (own.includes(o.id)) Object.assign(o, { from: undefined, claimed: true });
      if (same) { keep(); return { ok: true, why: '綁好了，這支手機可以修改你的房子和造型了。' }; } // the same string: only its key was new
      for (const one of own) if (!list.some(m => m.id === one) && this.room > 0) list.push({ id: one, state: 'sent', claimed: true, at: Date.now() });
      keep(); onRuntime('my-building', { phase: 'paired', code: player.slice(0, 4) }); reload(); return { ok: true };
    },
    async players() { if (closed) return { why: closed };
      try { const { status, data } = await host.ask('/api/players/public'); const list = status === 200 && Array.isArray(data) ? data.filter(o => stringOf(o?.id) === o?.id) : [];
        return list.length ? { ok: true, list: list.map(o => ({ id: o.id, count: Number(o.count) || 0, names: (o.names || []).map(n => String(n).slice(0, 12)) })) } : { ok: false, why: '還沒有公開的字串。', list: [] };
      } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'players', error }); return { ok: false, why: '現在連不到主機，晚一點再看。', list: [] }; }
    },
    /** Its picture to choose by: a URL, or '' when it has none. */
    async look(one) { if (closed) return ''; try { const bytes = await host.take(`/api/building/${one}/look.jpg`); return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); } catch { return ''; } },
    /** Out of the block (issue 1075): off this device; it stays on our Drive, so its ID brings it back. The town is laid out again at a free moment, out of the room. */
    async remove(gone) {
      const one = list.find(o => o.id === gone); if (!one) return false;
      list = list.filter(o => o.id !== gone); keep(); onRuntime('my-building', { phase: 'removed', code: gone.slice(0, 4) });
      try { await store.remove?.(gone); } catch (error) { onFailure('levels', 'MY_BUILDING_FAILED', { stage: 'remove', error }); }
      if (one.state === 'kept') { ready = true; settle(); } // once they left the room, not over the words
      return true;
    },
    watch() { if (closed) return undefined;
      // Kept ones, every few minutes while the app is open (issue 1241: 「要可以重做、然後更新」): a new version Claude packs comes
      // without waiting for the next start, and goes into the town at a free moment.
      if (!slow) slow = slowly(() => { if (!busy && list.some(o => o.state === 'kept')) void round(true); });
      if (watching) return; watching = true; let first = true; const again = async () => { await round(first); first = false; if (list.some(o => o.state === 'sent' || o.state === 'building' || o.redo)) later(again, EVERY); else watching = false; }; later(again, 0); },
    /** At the start, before the town is laid out: every one kept on this device, in the town. → how many. */
    async restore() { if (closed) return 0;
      let n = 0;
      for (const one of list.filter(o => o.state === 'kept')) if (await bring(one)) n++;
      return n;
    },
  };
}
