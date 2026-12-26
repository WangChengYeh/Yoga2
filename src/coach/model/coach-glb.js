// 換教練：a GLB the person chooses replaces Luna as the coach. The file is checked like any
// imported model (Yoga2-Humanoid-1 skeleton, glb-avatar.js), kept in this browser (IndexedDB)
// and used on every visit until it is removed. It never leaves the device.
import { loadUploadedAvatar } from './glb-avatar.js?v=0.20.119';
import { el } from '../../devices/display/dom.js?v=0.20.119';
import { createCoachStore, glbBytes } from './coach-store.js?v=0.20.119';
import { MINE, coachFile, coachNow } from './coaches.js?v=0.20.119';
import { net, LATER } from '../../devices/net/index.js?v=0.20.119';
export { createCoachStore } from './coach-store.js?v=0.20.119';

// The model to use as coach: the saved GLB, checked again, or null for Luna.
// hostMade: in a store app (#1656), a coach the host made (我的造型, kept by an app before 0.19.114) is not put on and is
// forgotten: the apps keep only what the person imported from the device or what came with the app.
export async function loadSavedCoach({ store = createCoachStore(), load = loadUploadedAvatar, again = fetchAgain, onAgain = () => {}, hostMade = false } = {}) {
  const saved = await store.load().catch(() => null);
  if (!saved) return null;
  if (hostMade && String(saved.name || '').endsWith(MINE)) { await store.remove?.({ last: 'drop' }).catch(() => {}); return null; }
  const made = async glb => ({ model: await load({ schema: 3, glb, name: saved.name }), name: saved.name, glb });
  try { return await made(saved.glb); } catch (error) {
    // What was kept cannot be read (issue 926). One of the app's own coaches is fetched once more and kept again.
    const glb = await again(saved.name).catch(() => null); if (!glb) throw error;
    const coach = await made(glb); onAgain(error); await store.save(glb, saved.name).catch(() => {}); return coach;
  }
}
// One of the app's own coaches, kept before its file was made anew: 阿中 chosen before 0.20.52 never opened his mouth, for the kept file was the coach for ever,
// and the Cosplay 館 does not put on again who is there. The new file comes after the start, behind all else, and is the coach from the next visit on.
// → the coach's id, or null: nothing newer, or another coach was chosen meanwhile.
export async function renewSavedCoach({ store = createCoachStore(), get = c => ownFile(c, { priority: LATER }) } = {}) {
  const saved = await store.load(), c = saved ? coachNow(saved.name) : null; if (!c?.file || (saved.glb.byteLength ?? saved.glb.size) === c.bytes) return null;
  const mine = asked, glb = await glbBytes(await get(c)); if (mine !== asked || glb.byteLength !== c.bytes) return null;
  await store.save(glb, c.name); return c.id;
}
const ownFile = (c, how) => net.get(coachFile(c.file, c.sha), { bytes: c.bytes, what: 'Coach', ...how });
async function fetchAgain(name) { const c = coachNow(name); return c?.file ? ownFile(c) : null; }

// Changing the coach, for whoever asks (the 「換教練」 card, the Cosplay 館): checked, kept, and put on the stage where she is
// (issue 1107: 「換GLB 不需要退出，可能要久一點」) by the one way app.js puts a coach there, at the start and now (setCoachWearer).
// Without it (a check of its own) the page starts again with it. checked: one of the app's own files, checked when it was
// made; loadSavedCoach() looks at every file again anyway. → true: she was changed and the page stays.
// free(): no show has her now. A show's rig takes hold of the coach's own bones at its start (show-rig.js): another one put on
// in the middle lay under the floor to the show's end. Kept at once, put on when the show is over, one at a time.
// luna(): Luna's own file. It is here before the coach on the stage is touched (luna() below), and goes with the wearer: { luna: its bytes }.
let wearer = null, noShow = () => true, lunaFile = null, brought = null, asked = 0, panel = () => {}; // panel: the 「換教練」 card says who the coach is now, whoever changed it
export const setCoachWearer = (fn, { free = () => true, luna = null } = {}) => { wearer = fn; noShow = free; lunaFile = luna; brought = null; };
export const AFTER_SHOW = '已經存好了，表演結束就換上。';
let next = null, wearing = null; // next: waits for the show's end; wearing: being put on
const puts = w => (next ??= (async () => {
  do await (wearing ? wearing.catch(() => {}) : noShow() ? null : new Promise(done => setTimeout(done, 250))); while (wearing || !noShow());
  next = null; // from here on a further change is a new one
  const luna = brought; brought = null; wearing = (async () => w({ luna }))(); try { await wearing; } finally { wearing = null; }
})());
/** One being put on just now, or null: a show that begins waits for her. */
export const coachReady = () => wearing?.catch(() => {}) ?? null;
export function createCoachSwitch({ store = createCoachStore(), load = loadUploadedAvatar, reload = () => globalThis.location.reload(), wear = () => wearer } = {}) {
  const put = async waits => { const w = wear(); if (w) { if (!noShow()) waits(AFTER_SHOW); await puts(w); panel(); return true; } reload(); return false; };
  return {
    // glb: its bytes, or the file the person picked (read once, here).
    // waits(text): a show is on; what to say until she is changed. keep: an AI changes her, the one before can come back (back()).
    async use(glb, name, { checked = false, before = () => {}, waits = () => {}, keep = false } = {}) { const bytes = await glbBytes(glb); if (!checked) await load({ schema: 3, glb: bytes, name }); asked++; await store.save(bytes, name, { last: keep ? 'keep' : 'drop' }); before(); return put(waits); },
    // Without her file nothing changes: the coach there stays, on the stage and in the store.
    async luna({ before = () => {}, waits = () => {}, keep = false } = {}) {
      const mine = ++asked; before();
      if (wear() && lunaFile) {
        let file; try { file = await lunaFile(); } catch (error) { if (mine !== asked) return true; throw new Error('Luna 沒有下載完，教練先不換，網路好一點再按一次。', { cause: error }); }
        if (mine !== asked) return true; // another coach was chosen meanwhile: that one it is
        brought = file;
      }
      await store.remove({ last: keep ? 'keep' : 'drop' }); return put(waits);
    },
    /** The one before (coach-store.js back). → its name, or null. */
    async back({ waits = () => {} } = {}) { if ((await store.before())?.luna) { await this.luna({ waits, keep: true }); return 'Luna'; } const name = await store.back(); if (!name) return null; asked++; await put(waits); return name; },
  };
}

// The 「換教練」 card: choose a GLB (checked before it is kept), or go back to Luna. current: her name now (null: Luna), or a
// function that says it: asked again after every change, since the page stays (issue 1107).
export function setupCoachPanel({ document, store = createCoachStore(), load = loadUploadedAvatar, reload = () => globalThis.location.reload(), current = null } = {}) {
  const $ = id => el(document, id), status = $('coach-glb-status'), change = createCoachSwitch({ store, load, reload });
  const say = text => { if (status) status.textContent = text; };
  const show = () => { const name = typeof current === 'function' ? current() : current; say(name ? `目前教練：${name}${/\.glb$/i.test(name) ? '（你的 GLB）' : ''}。` : '目前教練：Luna（預設）。'); if ($('coach-reset')) $('coach-reset').hidden = !name; };
  show(); if (typeof current === 'function') panel = show;
  $('coach-glb')?.addEventListener('change', async () => {
    const file = $('coach-glb').files?.[0]; $('coach-glb').value = '';
    if (!file) return;
    say(`正在檢查 ${file.name}…`);
    try {
      await change.use(file, file.name, { before: () => say(`正在換成 ${file.name}…`), waits: say });
    } catch (error) { say(`不能用這個檔案：${error?.message || error}`); }
  });
  $('coach-reset')?.addEventListener('click', async () => {
    try { await change.luna({ before: () => say('正在換回 Luna…'), waits: say }); }
    catch (error) { say(`還原失敗：${error?.message || error}`); }
  });
}
