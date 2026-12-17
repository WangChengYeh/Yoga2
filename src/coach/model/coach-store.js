// Where the person's own coach GLB is kept (IndexedDB). Apart from coach-glb.js so that early.js can ask, before the
// app's code is here, whether Luna is needed at all.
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
    // The bytes themselves, not a Blob: an iPhone keeps a Blob as a file beside the data base, and a page that started
    // again while it was being written could not read it any more (issue 926: NotReadableError, and Luna was back).
    load: () => run('readonly', s => s.get(KEY)).then(v => v?.glb instanceof Blob ? v : v?.glb?.byteLength ? { ...v, glb: new Blob([v.glb], { type: 'model/gltf-binary' }) } : null),
    save: async (file, name) => { const glb = file instanceof Blob ? await file.arrayBuffer() : file; return run('readwrite', s => s.put({ glb, name: String(name || 'coach.glb').slice(0, 160) }, KEY)); },
    remove: () => run('readwrite', s => s.delete(KEY)),
  };
}
