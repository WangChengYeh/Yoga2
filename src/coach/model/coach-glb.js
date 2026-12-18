// 換教練：a GLB the person chooses replaces Luna as the coach. The file is checked like any
// imported model (Yoga2-Humanoid-1 skeleton, glb-avatar.js), kept in this browser (IndexedDB)
// and used on every visit until it is removed. It never leaves the device.
import { loadUploadedAvatar } from './glb-avatar.js?v=0.18.93';
import { el } from '../../devices/display/dom.js?v=0.18.93';
import { createCoachStore, glbBytes } from './coach-store.js?v=0.18.93';
import { coachFile, coachNow } from './coaches.js?v=0.18.93';
import { net } from '../../devices/net/index.js?v=0.18.93';
export { createCoachStore } from './coach-store.js?v=0.18.93';

// The model to use as coach: the saved GLB, checked again, or null for Luna.
export async function loadSavedCoach({ store = createCoachStore(), load = loadUploadedAvatar, again = fetchAgain, onAgain = () => {} } = {}) {
  const saved = await store.load().catch(() => null);
  if (!saved) return null;
  const made = async glb => ({ model: await load({ schema: 3, glb, name: saved.name }), name: saved.name, glb });
  try { return await made(saved.glb); } catch (error) {
    // What was kept cannot be read (issue 926). One of the app's own coaches is fetched once more and kept again.
    const glb = await again(saved.name).catch(() => null); if (!glb) throw error;
    const coach = await made(glb); onAgain(error); await store.save(glb, saved.name).catch(() => {}); return coach;
  }
}
async function fetchAgain(name) { const c = coachNow(name); return c?.file ? net.get(coachFile(c.file, c.sha), { bytes: c.bytes, what: 'Coach' }) : null; }

// Changing the coach, for whoever asks (the 「換教練」 card, the Cosplay 館): checked, kept, and the page starts again with
// it. checked: one of the app's own files, checked when it was made; loadSavedCoach() looks at every file again anyway, and
// a phone's memory does not have to hold a second coach.
export function createCoachSwitch({ store = createCoachStore(), load = loadUploadedAvatar, reload = () => globalThis.location.reload() } = {}) {
  return {
    // glb: its bytes, or the file the person picked (read once, here).
    async use(glb, name, { checked = false, before = () => {} } = {}) { const bytes = await glbBytes(glb); if (!checked) await load({ schema: 3, glb: bytes, name }); await store.save(bytes, name); before(); reload(); },
    async luna({ before = () => {} } = {}) { await store.remove(); before(); reload(); },
  };
}

// The 「換教練」 card: choose a GLB (checked before it is kept), or go back to Luna.
export function setupCoachPanel({ document, store = createCoachStore(), load = loadUploadedAvatar, reload = () => globalThis.location.reload(), current = null } = {}) {
  const $ = id => el(document, id), status = $('coach-glb-status'), change = createCoachSwitch({ store, load, reload });
  const say = text => { if (status) status.textContent = text; };
  say(current ? `目前教練：${current}${/\.glb$/i.test(current) ? '（你的 GLB）' : ''}。` : '目前教練：Luna（預設）。');
  if ($('coach-reset')) $('coach-reset').hidden = !current;
  $('coach-glb')?.addEventListener('change', async () => {
    const file = $('coach-glb').files?.[0]; $('coach-glb').value = '';
    if (!file) return;
    say(`正在檢查 ${file.name}…`);
    try {
      await change.use(file, file.name, { before: () => say(`已換成 ${file.name}，重新載入畫面…`) });
    } catch (error) { say(`不能用這個檔案：${error?.message || error}`); }
  });
  $('coach-reset')?.addEventListener('click', async () => {
    try { await change.luna({ before: () => say('已還原 Luna，重新載入畫面…') }); }
    catch (error) { say(`還原失敗：${error?.message || error}`); }
  });
}
