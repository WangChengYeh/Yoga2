// 流程層・AI 下載、換上、退回教練的 GLB (docs/REMOTE.md, issue 2477; ChengYeh, 2026-12-26: 「AI 可以上传课程包，也可以把 GLB upload 进来」). The same road as the 換教練 card
// (coach/model/coach-glb.js): checked first, kept on this phone alone, put on where she stands; one that is no good changes nothing. The one before is kept.
import { createCoachStore, createCoachSwitch } from '../coach/model/coach-glb.js?v=0.20.117';
import { net } from '../devices/net/index.js?v=0.20.117';
import { coachUrl } from './early.js?v=0.20.117';

export const PIECE = 30000 /* bytes in one part: as base64 it fits what the phone takes at once */, MOST_BYTES = 30 * 1024 * 1024, PARTS = Math.ceil(MOST_BYTES / PIECE);
const encode = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const decode = text => { try { return Uint8Array.from(atob(text), c => c.charCodeAt(0)); } catch { return null; } };

export function createRemoteCoach({ store = createCoachStore(), change = createCoachSwitch({ store }), luna = () => net.get(coachUrl(), { what: 'Coach' }), fetchFile = url => net.get(url, { what: 'Coach' }), byAddress = () => true /* a store app takes nothing from an address (RULES.md 自訂內容, issue 1656): in parts only */ } = {}) {
  // A show has her: she is changed when it is over, but the AI is answered now (a request waits only so long). → { later: what to say, or '', done }
  const soon = run => new Promise((answer, no) => { run(words => answer({ later: words })).then(done => answer({ later: '', done }), no); });
  let parts = [], got = 0, out = null; // out: the file that is being taken down { name, bytes }
  const put = async (bytes, name) => {
    try { const { later } = await soon(waits => change.use(bytes, name, { keep: true, waits })); return { ok: true, text: later || `換上了，現在的教練是 ${name}。` }; }
    catch (error) { return { ok: false, error: `不能用這個檔案：${error?.message || error} 教練沒有換。` }; }
  };
  return {
    /** This version takes a file from an address (remote-commands.js says so in its list then). */
    get byAddress() { return Boolean(byAddress()); },
    async get(part = 1) {
      if (part === 1 || !out) { const saved = await store.load().catch(() => null), glb = saved?.glb ?? await luna(); out = { name: saved?.name ?? 'Luna.glb', bytes: new Uint8Array(glb instanceof Blob ? await glb.arrayBuffer() : glb) }; }
      const of = Math.ceil(out.bytes.length / PIECE); if (part > of) return null; const data = encode(out.bytes.subarray((part - 1) * PIECE, part * PIECE)), { name, bytes } = out; if (part === of) out = null;
      return { name, bytes: bytes.length, part, of, data };
    },
    async add({ url, name = 'coach.glb', data, part = 1, of = 1 }) {
      if (url) {
        if (!byAddress()) return { ok: false, error: '這個版本不從網址下載檔案。請改成分段用 data 送。' };
        if (!/^https:\/\/\S+$/.test(url)) return { ok: false, error: '網址要是 https:// 開頭。' }; let bytes;
        try { bytes = await fetchFile(url); } catch (error) { return { ok: false, error: `下載不了：${String(error?.message || error).slice(0, 120)}。那個網站可能不讓 App 直接拿檔案，改成分段用 data 送。` }; }
        return (bytes.byteLength ?? bytes.size) > MOST_BYTES ? { ok: false, error: '檔案太大：最多 30 MB。' } : put(bytes, name);
      }
      if (!data) return { ok: false, error: '要寫 url，或用 data 分段送。' };
      if (part > of || (part !== parts.length + 1 && part !== 1)) return { ok: false, error: `要照順序送：現在等的是第 ${parts.length + 1} 份。從第 1 份重新開始也可以。` };
      if (part === 1) { parts = []; got = 0; } const bytes = decode(data); if (!bytes) return { ok: false, error: '這一份不是 base64。' };
      parts.push(bytes); got += bytes.length; if (got > MOST_BYTES) { parts = []; got = 0; return { ok: false, error: '檔案太大：最多 30 MB。' }; }
      if (part < of) return { ok: true, text: `收到第 ${part} 份，共 ${of} 份。` };
      const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } parts = []; got = 0; return put(all.buffer, name);
    },
    async restore(to) {
      try {
        if (to === 'luna') { const { later } = await soon(waits => change.luna({ keep: true, waits })); return { ok: true, text: later || '換回 Luna 了。原來那個教練留著，可以用 previous 拿回來。' }; }
        const { later, done } = await soon(waits => change.back({ waits })); return later || done ? { ok: true, text: later || `退回上一個教練：${done}。` } : { ok: false, error: '沒有上一個教練可以退。' };
      } catch (error) { return { ok: false, error: `沒換成：${error?.message || error}` }; }
    },
  };
}
