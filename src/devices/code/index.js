// 程式檔 (docs/MODULES.md): the app's own code files, loaded while it runs (a level's venue and show, the camera's
// pose model). Issue 627 (「去健身房失敗」, iPhone, iOS 27): measured in the iOS 27 simulator, a module whose
// dependency failed to load once fails again at once, every time, for the life of the page, with no new request,
// even under a changed address (iOS 17 asks again and gets it). One bad moment of the app's own server and the gym,
// the ring and the camera never load again. Only starting the page again clears it.
// One owner for this: load() says why a load failed (the server down, or the page's memory of a failure), and
// restart() starts the page again with a note of what to go back to (takeResume() after it is up).
import { frontOf } from '../display/front.js?v=0.20.115';
export const CODE_LOAD_FAILED = /Importing a module script failed|error loading dynamically imported module|Failed to fetch dynamically imported module|Load failed/i;
export const isCodeLoadFailure = error => CODE_LOAD_FAILED.test(String(error?.message || error || ''));

// A kept place farther out than this (m from the mat) is on no map: the town reaches 66 m (coach/roam/hill.js TOWN_EXTENT; tests/code-files.test.js holds them together).
const ON_MAP = 100;
const PLACE = 'yoga2.place', VIEW = 'yoga2.view', KEY = 'yoga2.resume', RESTARTS = 'yoga2.restarts';

export function createCodeFiles({ fetch = globalThis.fetch, storage = globalThis.sessionStorage, reload = () => globalThis.location?.reload(), askApp = () => globalThis.webkit?.messageHandlers?.yoga2Server?.postMessage('check') ?? null, probeUrl = './version.json', wait = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), tries = 4, onRuntime = () => {}, onFailure = () => {} } = {}) {
  // Does the app's server answer? It may be starting again (iOS takes it from an app in the background): a few tries.
  const asks = async n => {
    for (let i = 0; i < n; i++) {
      try { const r = await fetch(`${probeUrl}${probeUrl.includes('?') ? '&' : '?'}probe=${now()}`, { cache: 'no-store' }); if (r?.ok) return true; } catch { /* not yet */ }
      if (i < n - 1) await wait(1500);
    }
    return false;
  };
  // Not answering: the app is asked to look (issue 1417, iPhone: nothing answered for minutes and nobody started it again).
  // It asks itself and starts its listener again if need be: answering then, the page asks once more. The app answering
  // itself and still not the page is WebKit's side, kept apart in the bundle ('webkit-fails').
  async function serverAnswers() {
    if (await asks(tries)) return true;
    let app = null; try { app = await askApp(); } catch { /* no app, or it could not answer */ }
    if (!app) return false;
    try { const page = globalThis.window || globalThis; page.__yoga2LocalServer = { ...(page.__yoga2LocalServer || {}), notes: app.notes || [] }; } catch {}
    onRuntime('local-server', { phase: app.answers ? 'answers' : 'down', code: String((app.notes || []).at(-1) || '').slice(0, 80) });
    if (app.answers && await asks(2)) return true;
    if (app.answers) onRuntime('code-load', { phase: 'webkit-fails', code: 'server answers itself' });
    return false;
  }
  const read = key => { try { return JSON.parse(storage?.getItem(key) || 'null'); } catch { return null; } };
  return {
    isCodeLoadFailure,
    serverAnswers,
    /**
     * load(name, () => import(...)): the module, or the error with `why`: 'server-down' (the app's server does not
     * answer) or 'remembered' (it answers, the page will not load the file again: restart() clears it).
     */
    async load(name, fn) {
      try { return await fn(); }
      catch (error) {
        if (!isCodeLoadFailure(error)) { try { onFailure('code', 'LOAD_ERROR', { stage: name, error }); } catch {} throw error; }
        const answers = await serverAnswers(); error.why = answers ? 'remembered' : 'server-down';
        try { onFailure('code', answers ? 'LOAD_REMEMBERED' : 'SERVER_DOWN', { stage: name, error }); } catch {}
        onRuntime('code-load', { phase: error.why, code: name });
        throw error;
      }
    },
    /** May the page start again now? Not twice within two minutes (a loop would never let the person in). */
    get mayRestart() { if (storage?.lasts === false) return false; /* src/index.html own-storage: a reload would forget this one */ const r = read(RESTARTS); return !(r && now() - r.at < 120000); },
    /** Start the page again; resume: what to go back to once it is up ({ level: id }). */
    restart(resume = {}) {
      try { storage?.setItem(KEY, JSON.stringify({ ...resume, at: now() })); storage?.setItem(RESTARTS, JSON.stringify({ at: now() })); } catch {}
      onRuntime('code-load', { phase: 'restart', code: resume.level || resume.reason || 'none' });
      reload();
    },
    /** Where she stands in the town is kept while the page goes (an update, a reload; issue 787); where: () → { x, z, heading, facing: the way the
     *  street's view looks, wide: it is the whole town's } or null; the last two so the camera comes back as well (issue 1185). */
    keepPlace(where, page = globalThis) {
      const save = () => { const p = where(); try { if (p) storage?.setItem(PLACE, JSON.stringify({ x: p.x, z: p.z, heading: p.heading, facing: p.facing, wide: p.wide })); else storage?.removeItem(PLACE); } catch {} };
      frontOf(page.document, page).on({ gone: save }); return save;
    },
    /** The place kept by the page before this one, once; null: the yoga room. */
    takePlace() {
      const p = read(PLACE); try { storage?.removeItem(PLACE); } catch {}
      return p && [p.x, p.z, p.heading].every(Number.isFinite) && Math.abs(p.x) < ON_MAP && Math.abs(p.z) < ON_MAP ? { x: p.x, z: p.z, heading: p.heading, ...(Number.isFinite(p.facing) ? { facing: p.facing } : {}), ...(p.wide ? { wide: true } : {}) } : null;
    },
    /** The person's camera (turned, up or down, near or far) is kept while the page goes, as her place is (issue 1185:
     *  「Version reload, 嘗試使用原有的相機角度」); view: () → { turnDeg, upDeg, zoom }. */
    keepView(view, page = globalThis) {
      const save = () => { const v = view(); try { if (v) storage?.setItem(VIEW, JSON.stringify({ turnDeg: v.turnDeg, upDeg: v.upDeg, zoom: v.zoom })); else storage?.removeItem(VIEW); } catch {} };
      frontOf(page.document, page).on({ gone: save }); return save;
    },
    /** The camera kept by the page before this one, once; null: none. */
    takeView() {
      const v = read(VIEW); try { storage?.removeItem(VIEW); } catch {}
      return v && [v.turnDeg, v.upDeg, v.zoom].every(Number.isFinite) && v.zoom > 0 ? { turnDeg: v.turnDeg, upDeg: v.upDeg, zoom: v.zoom } : null;
    },
    /** After a restart: what to go back to (once; nothing after a minute). */
    takeResume() {
      const r = read(KEY); try { storage?.removeItem(KEY); } catch {}
      return r && now() - r.at < 60000 ? r : null;
    },
  };
}
