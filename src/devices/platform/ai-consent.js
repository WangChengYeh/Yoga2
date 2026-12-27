// 裝置・打開「讓 AI 操作」之前 (docs/REMOTE.md, issue 2297). The person, 2026-12-25: 「開啟時必須講明，所有資訊都給外部LLM」. Asked each time either switch goes from off to on,
// over the Wi-Fi or through the cloud; nothing is opened before 「同意並開啟」. The app's native side takes 'on' only with AGREED (RemoteGuard.agreed),
// so a page that did not ask cannot open it, and whoever had it on before these words starts with it off.
import { el } from '../display/dom.js?v=0.20.132';
export const AGREED = 'agreed-2'; // another number when the words change in meaning: then everybody is asked again
/** way: on the web page, 'webmcp' or 'host' (issue 2784), in the apps 'relay' or 'own' (issue 2808): the words of that way are shown too. → Promise<boolean>. */
export function askConsent(document, way = '') {
  const box = el(document, 'ai-consent'), yes = el(document, 'ai-consent-yes'), no = el(document, 'ai-consent-no'); if (!box || !yes || !no) return Promise.resolve(false);
  if (box.dataset) box.dataset.way = way; // '' again for a way without words of its own
  return new Promise(done => {
    const end = agreed => { yes.onclick = no.onclick = box.oncancel = null; if (box.close) box.close(); else box.removeAttribute('open'); done(agreed); };
    yes.onclick = () => end(true); no.onclick = () => end(false); box.oncancel = event => { event.preventDefault?.(); end(false); };
    if (box.showModal) box.showModal(); else box.setAttribute('open', '');
    // From its first words: opened, a dialog goes to its first button, and on a phone on its side that hid the title and 「相機畫面」 (issue 2305).
    el(document, 'ai-consent-title')?.focus?.({ preventScroll: true }); box.scrollTop = 0;
  });
}
