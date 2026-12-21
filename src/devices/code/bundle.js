// 程式碼・一包下載來的程式 (docs/MODULES.md; issue 1007): a building of the player's own comes as a zip (made by Claude, kept on our host's
// Drive, fetched by its ID). Read here: the zip's files; its modules imported as the app's own modules are, their imports pointing at the
// app's files of this version, or at each other. Kept on the device (IndexedDB) so the town has it at once next time.
import { APP_VERSION } from '../../release.js?v=0.19.117';

const SRC = new URL('../../', import.meta.url); // the app's src/, where a module of the bundle would stand
const utf8 = new TextDecoder();
/** The files in a zip: Map(name → Uint8Array). Stored entries, and deflated ones where the browser can inflate. */
export async function readZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map();
  let end = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a zip');
  let at = v.getUint32(end + 16, true); const count = v.getUint16(end + 10, true);
  for (let n = 0; n < count; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('a broken zip');
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLong = v.getUint16(at + 28, true), extra = v.getUint16(at + 30, true), note = v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
    const name = utf8.decode(b.subarray(at + 46, at + 46 + nameLong)); at += 46 + nameLong + extra + note;
    if (name.endsWith('/')) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = b.subarray(start, start + size);
    if (method === 0) out.set(name, raw);
    else if (method === 8 && globalThis.DecompressionStream) out.set(name, new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
    else throw new Error(`${name}: a kind of zip this device cannot open`);
  }
  return out;
}
const SPEC = /(\bimport\s*(?:[^'"()]*?\bfrom\s*)?|\bexport\s+[^'"()]*?\bfrom\s*|\bimport\s*\(\s*)(['"])([^'"]+)\2/g;
/**
 * The modules of the bundle (files: Map name → bytes; names as in src/, e.g. buildings/own-1a2b3c4d.js) imported. A relative import goes to
 * the bundle's own file where it has one, else to the app's file of this version; 'three' and the like stay as the page maps them.
 * → Map(name → module).
 */
export async function importBundle(files, { load = url => import(url), url = blob => URL.createObjectURL(blob) } = {}) {
  const js = [...files.keys()].filter(n => n.endsWith('.js')), urls = new Map(), done = new Map(), doing = new Set();
  const own = path => js.find(n => new URL(n, SRC).pathname === path);
  async function make(name) {
    if (urls.has(name)) return urls.get(name); if (doing.has(name)) throw new Error(`${name}: its imports go round`); doing.add(name);
    let text = utf8.decode(files.get(name)); const at = new URL(name, SRC), wants = [];
    text.replace(SPEC, (_, __, ___, spec) => { if (/^\.\.?\//.test(spec)) wants.push(spec); return _; });
    const to = new Map(); for (const spec of wants) { const target = new URL(spec, at), mine = own(target.pathname); to.set(spec, mine ? await make(mine) : (target.search = '', target.searchParams.set('v', APP_VERSION), target.href)); }
    text = text.replace(SPEC, (all, head, q, spec) => (to.has(spec) ? `${head}${q}${to.get(spec)}${q}` : all));
    const made = url(new Blob([text], { type: 'text/javascript' })); urls.set(name, made); doing.delete(name); return made;
  }
  for (const name of js) done.set(name, await load(await make(name)));
  return done;
}
const DB = 'yoga2.buildings', STORE = 'zips';
/** Where the zips are kept on the device: get(id), put(id, bytes), remove(id), all() → ids. */
export function createBundleStore({ indexedDB = globalThis.indexedDB } = {}) {
  let db = null;
  const open = () => db ||= new Promise((ok, no) => { if (!indexedDB) return no(new Error('這個瀏覽器不能保存樓。')); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const tx = d.transaction(STORE, mode), r = fn(tx.objectStore(STORE)); let value; r.onsuccess = () => { value = r.result; }; tx.oncomplete = () => ok(value); tx.onerror = tx.onabort = () => no(tx.error); }); };
  return { get: id => run('readonly', s => s.get(id)), put: (id, bytes) => run('readwrite', s => s.put(bytes, id)), remove: id => run('readwrite', s => s.delete(id)), all: () => run('readonly', s => s.getAllKeys()) };
}
