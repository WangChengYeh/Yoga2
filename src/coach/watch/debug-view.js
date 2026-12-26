// 相機／骨架除錯畫面: the camera picture with her skeleton, beside the coach. The one owner of when it is seen (the person,
// issue 1421: 「把相機/骨架除錯變成一個標準的module, 什麼時候開，什麼時候關，menu可以force打開」):
//   - in a lesson (its course bar is shown: in the hall or in a level) with the camera open, it is open (issue 1415: 「做瑜伽的話預設就…打開」;
//     issue 1434: 「除錯的還在？可是camera 關閉」: with the camera closed there is nothing to show);
//   - out of it, it is closed (issue 1421: 「離開預設就要關閉相機除錯」);
//   - the menu's 強制打開 (#camera-debug, off unless the person ticks it) has it open everywhere.
// Nothing else opens or closes it: pose-panel.js, the skeleton drawn over the picture and the report ask `shown`.
import { el, one } from '../../devices/display/dom.js?v=0.20.110';
// A lesson on: its course bar is on the screen (laid out, not hidden).
const lessonOn = document => { const bar = one(document, '.stage-playback'); return Boolean(bar && !bar.hidden && bar.getClientRects?.().length); };

export function createDebugView({ document = globalThis.document, preview, onChange = () => {}, practicing = () => lessonOn(document), cameraOn = () => true, every = 500, setInterval = globalThis.setInterval, Observer = globalThis.MutationObserver } = {}) {
  const box = el(document, 'camera-debug');
  const forced = () => Boolean(box?.checked);
  let shown = null;
  function update() {
    const on = forced() || (practicing() && cameraOn());
    if (on === shown) return on;
    shown = on; preview?.classList.toggle('camera-debug-visible', on); preview?.setAttribute('aria-hidden', String(!on)); onChange(on);
    return on;
  }
  box?.addEventListener('change', update);
  update(); setInterval?.(update, every)?.unref?.();   // the camera opens and closes without telling: looked at twice a second
  // What hides the course bar (style.css) is written on the page's root: the same moment, not up to half a second later, when the black over
  // the way back to the map was open again and the camera picture stood under the map (issue 2154).
  if (Observer && document?.documentElement) new Observer(update).observe(document.documentElement, { attributes: true, attributeFilter: ['data-level-phase', 'data-play-mode'] });
  return {
    update,
    get shown() { return Boolean(shown); },
    get diagnostics() { return { shown: Boolean(shown), forced: forced(), lesson: practicing(), camera: cameraOn() }; },
  };
}
