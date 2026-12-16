// 換教練：a GLB the person chooses replaces Luna as the coach. The file is checked like any
// imported model (Yoga2-Humanoid-1 skeleton, glb-avatar.js), kept in this browser (IndexedDB)
// and used on every visit until it is removed. It never leaves the device.
import { loadUploadedAvatar } from './glb-avatar.js?v=0.17.103';
import { el } from '../../devices/display/dom.js?v=0.17.103';

const DB = 'yoga2.coach', STORE = 'files', KEY = 'current';
export function createCoachStore({ indexedDB = globalThis.indexedDB } = {}) {
  let db = null;
  const open = () => db ||= new Promise((resolve, reject) => {
    if (!indexedDB) return reject(new Error('這個瀏覽器不能保存模型。'));
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('無法開啟模型儲存。'));
  });
  const run = async (mode, fn) => { const d = await open(); return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode), request = fn(tx.objectStore(STORE)); let value;
    request.onsuccess = () => { value = request.result; }; tx.oncomplete = () => resolve(value); tx.onerror = tx.onabort = () => reject(tx.error || new Error('模型儲存失敗。'));
  }); };
  return {
    load: () => run('readonly', s => s.get(KEY)).then(v => v?.glb instanceof Blob ? v : null),
    save: (glb, name) => run('readwrite', s => s.put({ glb, name: String(name || 'coach.glb').slice(0, 160) }, KEY)),
    remove: () => run('readwrite', s => s.delete(KEY)),
  };
}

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
