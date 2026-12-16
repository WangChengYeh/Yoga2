// The camera's two models (pose 5.8 MB, face 3.8 MB), through the net (devices/net) on the website, where they come from
// another site: asked for when the camera is asked for, not when its permission has come, after Luna in the queue, and
// kept in this browser (their addresses name a version and never change). MediaPipe then reads them from memory
// (blob:). In the apps they are files on the device, read by MediaPipe itself.
import { net, SOON } from '../../devices/net/index.js?v=0.17.113';
const ASK = { priority: SOON, keep: true, what: 'Pose model' };
export function poseFiles(urls, { ask = net, here = globalThis.location?.href, URL: Url = globalThis.URL } = {}) {
  const away = u => { try { return new Url(u, here).origin !== new Url(here).origin; } catch { return false; } };
  return {
    ahead() { for (const u of urls) if (away(u)) ask.ahead(u, ASK); },
    /** use(addresses): the models' addresses to read them from; let go once use() is done. A model the net cannot bring is left to MediaPipe. */
    async with(use, { signal } = {}) {
      const made = [];
      const at = await Promise.all(urls.map(async u => {
        if (!away(u)) return u;
        try { const b = Url.createObjectURL(new Blob([await ask.get(u, { ...ASK, signal })])); made.push(b); return b; } catch (error) { if (signal?.aborted) throw error; return u; }
      }));
      try { return await use(...at); } finally { for (const b of made) Url.revokeObjectURL(b); }
    },
  };
}
