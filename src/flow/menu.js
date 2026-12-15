// 流程層・選單 (docs/MODULES.md): the ⋯ menu. Open, it holds the one pause (pause.js stops everything the coach does
// and starts it again, issue 578; issue 343: 「選項在scrolling動，後面的教練也在動」); it says nothing else to
// anybody. Its Demo button walks every level once (the person, 2026-12-14), and stops it.
import { el } from '../devices/display/dom.js?v=0.17.72';

/** levels(): the levels' flow once the 3D is ready (null before). say(text): the coach says it. */
export function setupMenu({ document, pause, levels = () => null, say = () => {}, onRuntime = () => {}, onFailure = () => {} }) {
  const menu = el(document, 'practice-settings'); let isOpen = false;
  menu?.addEventListener('toggle', () => {
    if (Boolean(menu.open) === isOpen) return; // toggle events can come late, after it changed back
    isOpen = Boolean(menu.open);
    if (isOpen) pause.hold('menu'); else pause.release('menu');
    onRuntime('menu', { phase: isOpen ? 'open' : 'close' });
  });
  const demoButton = el(document, 'demo-start');
  const demoLabel = on => { demoButton.textContent = on ? '停止 Demo' : 'Demo：每一關走一次'; demoButton.setAttribute('aria-pressed', String(on)); };
  demoButton?.addEventListener('click', async () => {
    const flow = levels();
    if (!flow) { say('3D 還在準備，好了再試一次。'); return; }
    if (flow.demoRunning) { flow.stopDemo(); demoLabel(false); return; }
    if (menu) menu.open = false;
    demoLabel(true);
    try { const r = await flow.demo(); onRuntime('demo', { phase: r.stopped ? 'stopped' : 'done', code: `${r.walked}/${r.of}` }); }
    catch (error) { onFailure('levels', 'DEMO_ERROR', { error }); }
    finally { demoLabel(false); }
  });
  return { get open() { return Boolean(menu?.open); } };
}
