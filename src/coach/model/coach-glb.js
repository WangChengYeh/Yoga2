// 換教練：a GLB the person chooses replaces Luna as the coach. The file is checked like any
// imported model (Yoga2-Humanoid-1 skeleton, glb-avatar.js), kept in this browser (IndexedDB)
// and used on every visit until it is removed. It never leaves the device.
import { loadUploadedAvatar } from './glb-avatar.js?v=0.17.111';
import { el } from '../../devices/display/dom.js?v=0.17.111';
import { createCoachStore } from './coach-store.js?v=0.17.111';
export { createCoachStore } from './coach-store.js?v=0.17.111';

// The model to use as coach: the saved GLB, checked again, or null for Luna.
export async function loadSavedCoach({ store = createCoachStore(), load = loadUploadedAvatar } = {}) {
  const saved = await store.load().catch(() => null);
  if (!saved) return null;
  return { model: await load({ schema: 3, glb: saved.glb, name: saved.name }), name: saved.name, glb: saved.glb };
}

// The 「換教練」 card: choose a GLB (checked before it is kept), or go back to Luna.
export function setupCoachPanel({ document, store = createCoachStore(), load = loadUploadedAvatar, reload = () => globalThis.location.reload(), current = null } = {}) {
  const $ = id => el(document, id), status = $('coach-glb-status');
  const say = text => { if (status) status.textContent = text; };
  say(current ? `目前教練：${current}（你的 GLB）。` : '目前教練：Luna（預設）。');
  if ($('coach-reset')) $('coach-reset').hidden = !current;
  $('coach-glb')?.addEventListener('change', async () => {
    const file = $('coach-glb').files?.[0]; $('coach-glb').value = '';
    if (!file) return;
    say(`正在檢查 ${file.name}…`);
    try {
      await load({ schema: 3, glb: file, name: file.name });
      await store.save(file, file.name);
      say(`已換成 ${file.name}，重新載入畫面…`); reload();
    } catch (error) { say(`不能用這個檔案：${error?.message || error}`); }
  });
  $('coach-reset')?.addEventListener('click', async () => {
    try { await store.remove(); say('已還原 Luna，重新載入畫面…'); reload(); }
    catch (error) { say(`還原失敗：${error?.message || error}`); }
  });
}
