// Where the person's own coach GLB is kept (IndexedDB). Apart from coach-glb.js so that early.js can ask, before the
// app's code is here, whether Luna is needed at all.
const DB = 'yoga2.coach', STORE = 'files', KEY = 'current', BEFORE = 'before'; // the one that was the coach before this one, to go back to (issue 2477)
// A GLB in memory is its bytes (an ArrayBuffer); a Blob is only the file the person picked, read once, here (issue 1100:
// an iPhone could not read a Blob made in memory again: NotReadableError, and the coach did not change). Here, not in
// glb-file.js, so that early.js still needs few files.
export async function glbBytes(glb) {
  if (glb instanceof Blob) return glb.arrayBuffer();
  if (glb instanceof ArrayBuffer) return glb;
  if (ArrayBuffer.isView(glb)) return glb.byteOffset === 0 && glb.byteLength === glb.buffer.byteLength ? glb.buffer : glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  throw new Error('GLB 請使用 30 MB 以內的完整模型檔。');
}
/** db: another place of the same kind: the look edited last (flow/look-editor.js). */
export function createCoachStore({ indexedDB = globalThis.indexedDB, db: place = DB } = {}) {
  let db = null;
  const open = () => db ||= new Promise((resolve, reject) => {
    if (!indexedDB) return reject(new Error('這個瀏覽器不能保存模型。'));
    const request = indexedDB.open(place, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('無法開啟模型儲存。'));
  });
  const run = async (mode, fn) => { const d = await open(); return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode), request = fn(tx.objectStore(STORE)); let value;
    request.onsuccess = () => { value = request.result; }; tx.oncomplete = () => resolve(value); tx.onerror = tx.onabort = () => reject(tx.error || new Error('模型儲存失敗。'));
  }); };
  // The one before is kept only for an AI that changes the coach (last: 'keep'), and Luna is one too: she has no file here. What the person changes or takes
  // away with their own hand is gone, the one before with it (last: 'drop'). Neither: what is there is only repaired. No room for two: the new one goes on all the same.
  const NONE = { luna: true }, drop = () => run('readwrite', s => s.delete(BEFORE)).catch(() => {});
  const aside = async () => { try { const now = await run('readonly', s => s.get(KEY)); await run('readwrite', s => s.put(now?.glb ? now : NONE, BEFORE)); } catch { await drop(); } };
  const first = last => (last === 'keep' ? aside() : last === 'drop' ? drop() : null);
  return {
    // The bytes themselves, in and out, never a Blob: an iPhone keeps a Blob as a file beside the data base, and could
    // not read it any more (issue 926), nor one made in memory (issue 1100). A Blob kept by an older version is given as it is.
    load: () => run('readonly', s => s.get(KEY)).then(async v => v?.glb instanceof Blob ? v : v?.glb?.byteLength ? { ...v, glb: await glbBytes(v.glb) } : null),
    save: async (file, name, { last } = {}) => { const glb = await glbBytes(file); await first(last); return run('readwrite', s => s.put({ glb, name: String(name || 'coach.glb').slice(0, 160) }, KEY)); },
    remove: async ({ last } = {}) => { if (last !== 'keep' || (await run('readonly', s => s.get(KEY)).catch(() => null))?.glb) await first(last); /* Luna already: who was before her stays kept */ return run('readwrite', s => s.delete(KEY)); },
    /** Who was the coach before: { name }, { luna: true }, or null: nobody is kept. */
    before: async () => { const was = await run('readonly', s => s.get(BEFORE)); return was?.luna ? { luna: true } : was?.glb ? { name: was.name } : null; },
    /** The one before (a file, not Luna) is the coach again, and this one is the one before. → its name, or null: there is none. */
    back: async () => {
      const was = await run('readonly', s => s.get(BEFORE)), now = await run('readonly', s => s.get(KEY)); if (!was?.glb) return null;
      await run('readwrite', s => s.put(was, KEY)); await run('readwrite', s => s.put(now?.glb ? now : NONE, BEFORE)); return was.name;
    },
  };
}
