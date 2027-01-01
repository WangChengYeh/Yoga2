// 顯示・載入畫面 (docs/MODULES.md): the card over the stage while the 3D is not there: getting ready, coming back
// after the system took it (late: with 重新載入 beside the waiting), or failed (with 重新載入).
import { el, one } from './dom.js?v=0.21.30';

/** What the card says while the town is getting ready: as in index.html, which shows it before any code is here. */
export const STARTING = { title: '正在準備小鎮', detail: '正在載入教練，請稍候。' };

export function createLoadingScreen({ document, reload = () => document.defaultView?.location.reload() }) {
  const $ = id => el(document, id), spinner = () => one(document, '.spinner');
  $('retry')?.addEventListener('click', () => reload());
  const show = (title, detail, working) => { $('loading').hidden = false; $('loading-title').textContent = title; $('loading-detail').textContent = detail; spinner().hidden = !working; };
  let under = null; // what the card said when the system took the 3D (or that it was not there): it comes back with the 3D
  // Late, but here: the page's own 「未能啟動」 (index.html, boot-watch) goes, and the card says what goes on now.
  if (document.documentElement?.classList.contains('not-started')) { document.documentElement.classList.remove('not-started'); $('retry').hidden = true; show(STARTING.title, STARTING.detail, true); }
  return {
    hide() { if (under) under.hidden = true; else $('loading').hidden = true; },
    // The 3D is with the system, still working (the spinner turns).
    away(title, detail) { under ||= { hidden: $('loading').hidden, title: $('loading-title').textContent, detail: $('loading-detail').textContent, working: !spinner().hidden, retry: !$('retry').hidden }; $('retry').hidden = true; show(title, detail, true); },
    // It takes long: still waited for, and who does not want to may load the page anew. back() is as ever.
    late(title, detail) { if (!under) return; show(title, detail, true); $('retry').hidden = false; },
    // The 3D is here again: the card as it was, gone when nothing was being waited for.
    back() { if (!under) return; const { hidden, title, detail, working, retry } = under; under = null; show(title, detail, working); $('loading').hidden = hidden; $('retry').hidden = !retry; },
    // Only the line under the title (how far the download is).
    detail(text) { if (under) under.detail = text; else $('loading-detail').textContent = text; },
    // It failed: the reason and the reload button.
    failed(title, detail) { under = null; show(title, detail, false); $('retry').hidden = false; },
  };
}

/** What the loading card says while the coach is on her way (devices/net says how far). */
export function downloadText({ got, total }) {
  const mb = n => (n / 1e6).toFixed(1);
  // #1601: 載入, not 下載: in the apps she is inside the app; on the web the MB show it is coming down.
  return total ? `正在載入 Luna：${mb(got)} / ${mb(total)} MB（${Math.floor(got / total * 100)}%）` : '正在載入 Luna…';
}
