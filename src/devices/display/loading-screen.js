// 顯示・載入畫面 (docs/MODULES.md): the card over the stage while the 3D is not there: getting ready, coming back
// after the system took it, or failed (with 重新載入).
import { el, one } from './dom.js?v=0.17.107';

export function createLoadingScreen({ document, reload = () => document.defaultView?.location.reload() }) {
  const $ = id => el(document, id), spinner = () => one(document, '.spinner');
  $('retry')?.addEventListener('click', () => reload());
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
