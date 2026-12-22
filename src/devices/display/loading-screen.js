// 顯示・載入畫面 (docs/MODULES.md): the card over the stage while the 3D is not there: getting ready, coming back
// after the system took it, or failed (with 重新載入).
import { el, one } from './dom.js?v=0.19.156';

export function createLoadingScreen({ document, reload = () => document.defaultView?.location.reload() }) {
  const $ = id => el(document, id), spinner = () => one(document, '.spinner');
  $('retry')?.addEventListener('click', () => reload());
  // Late, but here: the page's own 「未能啟動」 (index.html, boot-watch) goes.
  if (document.documentElement?.classList.contains('not-started')) { document.documentElement.classList.remove('not-started'); $('retry').hidden = true; }
  const show = (title, detail, working) => { $('loading').hidden = false; $('loading-title').textContent = title; $('loading-detail').textContent = detail; spinner().hidden = !working; };
  return {
    hide() { $('loading').hidden = true; },
    // Still working (the spinner turns).
    working(title, detail) { show(title, detail, true); },
    // Only the line under the title (how far the download is).
    detail(text) { $('loading-detail').textContent = text; },
    // It failed: the reason and the reload button.
    failed(title, detail) { show(title, detail, false); $('retry').hidden = false; },
  };
}

/** What the loading card says while the coach is on her way (devices/net says how far). */
export function downloadText({ got, total }) {
  const mb = n => (n / 1e6).toFixed(1);
  // #1601: 載入, not 下載: in the apps she is inside the app; on the web the MB show it is coming down.
  return total ? `正在載入 Luna：${mb(got)} / ${mb(total)} MB（${Math.floor(got / total * 100)}%）` : '正在載入 Luna…';
}
