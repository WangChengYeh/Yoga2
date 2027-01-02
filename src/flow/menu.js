// 流程層・選單 (docs/MODULES.md): the ⋯ menu. Open, it holds the one pause (pause.js stops everything the coach does
// and starts it again, issue 578; issue 343: 「選項在scrolling動，後面的教練也在動」); it says nothing else to
// anybody. Its Tour button walks every level once from 第 1 關 (the person, 2026-12-14; 「把demo 改成tour」 2026-12-15), its Yoga
// button teaches every course in the yoga hall (issue 1389); its MV button plays the songs (flow/tour.js playMv()); a press stops the one that runs.
import { el } from '../devices/display/dom.js?v=0.21.32';
import { choose, english } from '../devices/language/index.js?v=0.21.32';
import { onDocument } from '../devices/touch/index.js?v=0.21.32';

/** levels(): the levels' flow once the 3D is ready (null before). say(text): the coach says it. letGo(): the look at a kitten ends (it holds the lesson still). */
/** 「隱私權政策」 (issue 2782): the page's own on the web; in an app the apps', as the page is written. In English it and the support page open at their English half (#en). */
export const ownPolicy = (document, app, inEnglish = english()) => {
  const link = document.querySelector?.('#credits a[href$="/privacy.html"]'); if (link && !app) link.href = link.href.replace('/privacy.html', '/privacy-web.html');
  if (inEnglish) for (const page of document.querySelectorAll?.('#credits a[href*="/privacy"], #credits a[href$="/support.html"]') ?? []) page.href = page.href.replace(/\.html$/, '.html#en');
};
/** 中文 or English: the page starts again in the other one. */
export function setupLanguage(document, win = document.defaultView, keep) {
  const box = el(document, 'language-choice'); if (!box?.querySelectorAll) return;
  for (const way of box.querySelectorAll('input')) { way.checked = way.value === (english() ? 'en' : 'zh'); way.addEventListener('change', () => { if (way.checked) choose(way.value, win, keep); }); }
}
export function setupMenu({ document, pause, levels = () => null, say = () => {}, letGo = () => {}, onRuntime = () => {}, onFailure = () => {}, keep /* the address of the lesson she is in, for the page in the other language */ }) {
  const menu = el(document, 'practice-settings'); let isOpen = false; setupLanguage(document, undefined, keep);
  const told = () => {
    if (Boolean(menu.open) === isOpen) return; // toggle events can come late, after it changed back
    isOpen = Boolean(menu.open);
    if (isOpen) pause.hold('menu'); else pause.release('menu');
    onRuntime('menu', { phase: isOpen ? 'open' : 'close' });
  };
  menu?.addEventListener('toggle', told);
  // Closed by the app, the pause ends in the same moment, not at the browser's late toggle event: what comes next (Tour's
  // first line, a course begun) was hushed, and the lesson that came back late cut the new one's first words.
  const shut = () => { if (!menu?.open) return false; menu.open = false; told(); return true; };
  // One thing at a time (found by the random person, 2026-12-17): with the menu open, a button outside it did its work
  // behind a stopped picture: 回地圖 led to an empty room, 繼續 ran the lesson unseen, the list of courses lay under the
  // menu. A press outside closes it first. The 3D is app.js's: a tap there closes the menu and does nothing else.
  onDocument(document, 'pointerdown', e => { if (menu?.open && !e.target?.closest?.('#practice-settings, #ai-consent') /* the question the menu's own switch asks (ai-consent.js) */ && e.target?.tagName !== 'CANVAS') shut(); }, true);
  onDocument(document, 'keydown', e => { if (e.key === 'Escape') shut(); });
  // Tour (闖關) and Full Class (issue 1389; its name, issue 2536: 「Yoga」 was the app's own too; every course in the yoga hall, one after the other): and MV (the person, 2026-12-31: the songs one after another, no lesson): one runs at a time; a press while
  // any of them runs stops it.
  const runs = [['tour-start', 'Tour：從第 1 關開始，有課的關各走一次', '停止 Tour', flow => flow.tour()], ['yoga-start', 'Full Class：在瑜伽館一堂接一堂上完每堂課', '停止 Full Class', flow => flow.yoga()], ['mv-start', 'MV：一首接一首，只有歌、舞和歌詞', '停止 MV', flow => flow.mv()]]
    .map(([id, idle, busy, start]) => ({ button: el(document, id), idle, busy, start }));
  const label = (run, on) => { if (!run.button) return; run.button.textContent = on ? run.busy : run.idle; run.button.setAttribute('aria-pressed', String(on)); };
  let turn = 0; // the one begun last: one that was stopped ends later, and the words on the buttons are not its any more
  for (const run of runs) run.button?.addEventListener('click', async () => {
    const flow = levels();
    if (!flow) { say('3D 還在準備，好了再試一次。'); return; }
    if (flow.tourRunning) { flow.stopTour(); for (const r of runs) label(r, false); return; }
    shut(); letGo(); // the person asks for her, as with the bar's 播放: what holds her still ends (pause-parts.js)
    const mine = ++turn; label(run, true);
    try { const r = await run.start(flow); onRuntime('tour', { phase: r.stopped ? 'stopped' : 'done', code: `${r.walked ?? r.taught}/${r.of}` }); }
    catch (error) { onFailure('levels', 'TOUR_ERROR', { error }); }
    finally { if (mine === turn) label(run, false); }
  });
  return { get open() { return Boolean(menu?.open); }, close: shut };
}
