// 流程層・選單 (docs/MODULES.md): the ⋯ menu. Open, it holds the one pause (pause.js stops everything the coach does
// and starts it again, issue 578; issue 343: 「選項在scrolling動，後面的教練也在動」); it says nothing else to
// anybody. Its Tour button walks every level once from 第 1 關 (the person, 2026-12-14; 「把demo 改成tour」 2026-12-15), and stops it.
import { el } from '../devices/display/dom.js?v=0.17.108';

/** levels(): the levels' flow once the 3D is ready (null before). say(text): the coach says it. */
export function setupMenu({ document, pause, levels = () => null, say = () => {}, onRuntime = () => {}, onFailure = () => {} }) {
  const menu = el(document, 'practice-settings'); let isOpen = false;
  menu?.addEventListener('toggle', () => {
    if (Boolean(menu.open) === isOpen) return; // toggle events can come late, after it changed back
    isOpen = Boolean(menu.open);
    if (isOpen) pause.hold('menu'); else pause.release('menu');
    onRuntime('menu', { phase: isOpen ? 'open' : 'close' });
  });
  const tourButton = el(document, 'tour-start');
  const tourLabel = on => { tourButton.textContent = on ? '停止 Tour' : 'Tour：從第 1 關每一關走一次'; tourButton.setAttribute('aria-pressed', String(on)); };
  tourButton?.addEventListener('click', async () => {
    const flow = levels();
    if (!flow) { say('3D 還在準備，好了再試一次。'); return; }
    if (flow.tourRunning) { flow.stopTour(); tourLabel(false); return; }
    if (menu) menu.open = false;
    tourLabel(true);
    try { const r = await flow.tour(); onRuntime('tour', { phase: r.stopped ? 'stopped' : 'done', code: `${r.walked}/${r.of}` }); }
    catch (error) { onFailure('levels', 'TOUR_ERROR', { error }); }
    finally { tourLabel(false); }
  });
  return { get open() { return Boolean(menu?.open); } };
}
