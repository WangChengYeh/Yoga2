// 流程層・造型編輯 (docs/MODULES.md; the person, 2027-01-02: 「cosplay 那一個就應該要有编辑能力」「叫做造型编辑」): the coach who is there is opened in the GLB
// Editor (tools/glb-editor/, ChatGPT's; the same files, no second editor), over the whole page; 「穿上」 puts the edited one on in place, 「匯出 GLB」 saves it.
// The editor is a page of its own, so it runs in a frame, written here from its layout.html and editor.js. That frame may ask nothing of the network
// (its Content-Security-Policy): the coach and the person's photos stay on the device. The web page and the four apps have it (「所有版本都上」); the files'
// address comes from scripts/sync-pages.mjs and scripts/build.mjs. 執行腳本 alone is the web page's: a store takes no app that runs a program from elsewhere.
import { net as theNet } from '../devices/net/index.js?v=0.21.41';
import { framed } from '../devices/display/editor-frame.js?v=0.21.41';
import { saveFile, savedMessage } from '../devices/platform/save-file.js?v=0.21.41';
import { createCoachStore, glbBytes } from '../coach/model/coach-store.js?v=0.21.41';
import { createCoachSwitch } from '../coach/model/coach-glb.js?v=0.21.41';
import { EDITED, coachNow, coachUnder, isEdited } from '../coach/model/coaches.js?v=0.21.41';

export const LOOK_EDITOR = 'look-editor'; // the name it holds the pause under
const AGAIN = 4000; // ms: 「離開」 with an edit not put on is pressed twice

/** The frame's bytes as this page's own: an ArrayBuffer made in the frame is no ArrayBuffer here (instanceof), and no check would take it. */
const ours = bytes => new Uint8Array(new Uint8Array(bytes)).buffer;
/** url: where tools/glb-editor/ is, or '' (no editor here). scripts: is 執行腳本 there? glb(): the coach's bytes now. name(): the name her GLB is kept under, null for Luna. limit(): the
 *  longest side of a picture on this device. hidden(): what she has on that is not in her model, said once. held(on): the page behind stands still, its microphone shut. */
export function createLookEditor({ url = '', scripts = true, document = globalThis.document, net = theNet, glb, name = () => null, limit = () => 4096, hidden = () => '', clothes = null, change = createCoachSwitch(), looks = createCoachStore({ db: 'yoga2.look' }),
  save = saveFile, page = framed, held = () => {}, tell = () => {}, now = () => performance.now(), onRuntime = () => {}, onFailure = () => {} } = {}) {
  let open = null, busy = false, kept = null, full = false /* the last one was worn but there was no room to keep it */, closing = -Infinity; // open: { box, editor }; kept: the name of the look kept here, null: none
  const base = () => coachNow(name()) || coachUnder(name());
  const called = () => `${base()?.name || String(name() || '教練').replace(/\.glb$/i, '').replace(EDITED, '')}${EDITED}`;
  const read = () => looks.load().then(v => { kept = v?.name || null; return v; }, () => null);
  const shut = () => { if (!open) return; const { box } = open; open = null; box?.remove(); held(false); onRuntime('look-editor', { phase: 'closed' }); };
  const fail = (stage, error) => onFailure('levels', 'LOOK_EDITOR_FAILED', { stage, error });
  // The edited one is checked and kept before the editor goes: one that cannot be used leaves the editor and the edit where they are.
  const wear = (bytes, as, before = () => {}) => change.use(bytes, as, { before: () => { clothes?.forget(as); before(); }, waits: tell });
  async function putOn() {
    if (busy || !open) return false; busy = true; const at = open, as = called();
    try {
      const bytes = ours(await at.editor.glb()); at.editor.notice('正在穿上…', 0);
      let copy = null; await wear(bytes, as, () => { shut(); copy = looks.save(bytes, as).then(() => { kept = as; full = false; }, error => { full = true; fail('keep', error); }); /* no room for a second copy: she wears it all the same */ });
      await copy; onRuntime('look-editor', { phase: 'worn' }); tell('穿上改好的造型了。'); return true;
    } catch (error) { if (open === at) at.editor.notice(/[\u4e00-\u9fff]/.test(error?.message) ? error.message : '沒有穿上，請再試一次。', 6000); else tell('改好的造型沒有穿上，從「改好的造型」再按一次。'); fail('wear', error); return false; } finally { busy = false; }
  }
  const file = ending => `yoga2-${base()?.id || 'coach'}-look${ending}`;
  /** A file the editor itself makes: a picture of the view, the view's settings. */
  async function saveAs(blob, ending) {
    const at = open; if (!at) return;
    try { const done = await save(new Blob([blob], { type: blob.type }), file(ending)); at.editor.notice(savedMessage(done, '檔案') || '檔案在「下載」裡。'); } catch (error) { at.editor.notice('沒有存成，請再試一次。', 6000); fail('export', error); }
  }
  async function exportIt() {
    if (busy || !open) return; busy = true; const at = open;
    try { const done = await save(new Blob([await at.editor.glb()], { type: 'model/gltf-binary' }), file('.glb')); at.editor.notice(savedMessage(done, 'GLB') || 'GLB 在「下載」裡。'); }
    catch (error) { at.editor.notice(/[\u4e00-\u9fff]/.test(error?.message) ? error.message : '沒有存成，請再試一次。', 6000); fail('export', error); } finally { busy = false; }
  }
  /** 「離開」, Escape, a phone's back gesture on the dialog. What was edited and not put on is asked about once. */
  function close() {
    if (!open) return; if (!open.editor) { shut(); return; } if (busy) return;
    if (open.editor.edited && now() - closing > AGAIN) { closing = now(); open.editor.notice('改好的還沒穿上，離開就不見了。再按一次「離開」就離開。', AGAIN); return; }
    shut();
  }
  return {
    get there() { return Boolean(url); }, get isOpen() { return Boolean(open); },
    /** The look kept on this device that is not on her now: whose it is, or null. */
    get kept() { return kept && !isEdited(name()) ? kept.replace(EDITED, '') : null; },
    read,
    async open() {
      if (!url || busy || open) return false; const mine = open = { box: null, editor: null };
      try {
        held(true); tell('');
        const made = page({ document, url: new URL(url, document.baseURI).href, net, scripts, onClose: close }); mine.box = made.box;
        const [editor, bytes] = await Promise.all([made.ready, glb()]); if (open !== mine) return false; // closed while it came
        await editor.open(bytes, { name: called(), limit: limit(), save: (blob, ending) => void saveAs(blob, ending) }); if (open !== mine) return false;
        mine.editor = editor; mine.has = made.has; made.controls({ putOn, exportIt, close }); editor.select('rect'); const note = hidden(); if (note) editor.notice(note, 7000);
        onRuntime('look-editor', { phase: 'open', code: base()?.id || 'own' }); return true;
      } catch (error) { if (open !== mine) return false; shut(); fail('open', error); tell('「造型編輯」沒有打開，網路好一點再試一次。'); return false; }
    },
    /** Before another coach takes her place: the edited look she has on is kept here. false: there is no room for it, and it would be gone. */
    async keep() {
      const as = name(); if (!isEdited(as)) return true;
      try { if (!full && (await looks.load())?.name === as) { kept = as; return true; } await looks.save(await glbBytes(await glb()), as); kept = as; full = false; return true; } catch (error) { fail('keep', error); return false; }
    },
    /** The look edited last, on her again. */
    async again() {
      if (busy || open) return false; busy = true;
      try { const look = await read(); if (!look) return false; tell('換上造型，馬上就好…'); await wear(await glbBytes(look.glb), look.name); tell('穿上改好的造型了。'); return true; }
      catch (error) { fail('again', error); tell('改好的造型沒有穿上，請再試一次。'); return false; } finally { busy = false; }
    },
    close, putOn, exportIt,
    /** Each app's self-test, in its own web view: it opens, the coach in it comes out as a GLB, it shuts. Nothing is put on or kept. */
    async selfTest() {
      const began = now(), steps = [], step = (name, ok, detail = '') => steps.push({ name, ok: Boolean(ok), detail: String(detail) });
      try {
        step('opens', await this.open()); const at = open;
        if (at?.editor) { const bytes = new Uint8Array(await at.editor.glb()); step('the coach comes out as a GLB', bytes.length > 1e5 && String.fromCharCode(...bytes.slice(0, 4)) === 'glTF', `${bytes.length} bytes`); step('執行腳本 only where it may be', at.has('runScript') === scripts); }
      } catch (error) { step('no error', false, error?.message); }
      if (open) shut(); step('shuts', !open && !document.querySelector?.('#look-editor'));
      return { ok: steps.length === 4 && steps.every(s => s.ok), steps, ms: Math.round(now() - began) };
    },
  };
}
