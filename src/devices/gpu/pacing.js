// 顯示卡・步調 (docs/MODULES.md): how fast the 3D is drawn and how the phone's work is shared between the 3D, the
// camera's pose model and the AI. One place owns the scheduler, the automatic load control, the person's settings
// (⋯ menu: FPS, AI wait, factors) and the pixel ratio; the rest of the program asks it.
import { performancePreferences } from './policy.js?v=0.17.107';
import { WorkloadScheduler } from './scheduler.js?v=0.17.107';
import { DualWorkload } from './budget.js?v=0.17.107';
import { el } from '../display/dom.js?v=0.17.107';

/**
 * powerSaving(): the person's 省電模式. iosWeb: an iPhone / iPad web page (fewer pixels leave the AI room, issue 372).
 * onChange(): the automatic control changed a factor. onSetting(preferences): the person changed a setting.
 * onTask(name, start, end): a timing for the task log. completion(): the GPU's own timing of the last frames.
 */
export function createPacing({ document, window, powerSaving = () => false, iosWeb = false, onRuntime = () => {}, onTask = () => {}, onChange = () => {}, onSetting = () => {}, completion = () => null }) {
  const preferences = performancePreferences();
  const adaptive = new DualWorkload({ onChange: d => { onRuntime('workload', { phase: 'factor-change', code: `cpu-${d.cpuFactor}-gpu-${d.gpuFactor}` }); onChange(d); showStatus(); } });
  // The automatic load control may slow the 3D, but not below 15 FPS (or the person's own lower setting):
  // on a Pixel 4 it went to 5–8 FPS after the AI ran, though the phone draws 60 FPS when the AI is idle.
  const effectiveRenderFPS = p => Math.max(Math.min(15, p.renderFPS), p.renderFPS * Math.min(adaptive.cpuFactor, adaptive.gpuFactor));
  const scheduler = new WorkloadScheduler({onEvent:e=>{if(e.kind!=='vision-frame')onRuntime('scheduler',{phase:e.phase,source:e.kind});if(e.phase==='start'&&e.startedAt>e.queuedAt)onTask(e.kind.startsWith('ai-')?'ai.wait':'vision.wait',e.queuedAt,e.startedAt);if(e.phase==='finish')onTask(['ai-inference','ai-guidance'].includes(e.kind)?'ai.wall':e.kind==='ai-load'?'ai.load':e.kind==='vision-frame'?'vision.wall':'load.wall',e.startedAt,e.atMs);}});
  const renderProfile = () => scheduler.profile({ renderFPS: effectiveRenderFPS(preferences.value), renderCap: 60, powerSaving: powerSaving() });
  // The most pixels per CSS pixel the 3D is ever drawn at here, before the automatic control lowers it.
  const maxPixelRatio = () => Math.min(window.devicePixelRatio || 1, iosWeb ? 1.25 : 1.75);
  function showStatus() { const p = preferences.value, box = el(document, 'workload-status'); if (box) box.textContent = `CPU factor ${adaptive.cpuFactor.toFixed(2)} · GPU factor ${adaptive.gpuFactor.toFixed(2)} · 3D 上限 ${effectiveRenderFPS(p)} FPS · AI 等待 ${p.responseSeconds} 秒`; }
  scheduler.setHidden(document.hidden); adaptive.setHidden(document.hidden);
  // The person's settings in the ⋯ menu.
  for(const [id,key] of [['render-fps','renderFPS'],['response-seconds','responseSeconds'],['auto-workload','auto'],['cpu-factor','cpuFactor'],['gpu-factor','gpuFactor']]){const input=el(document,id);if(key==='auto')input.checked=preferences.value.auto;else input.value=String(preferences.value[key]);input.addEventListener('change',()=>{const p=preferences.set({[key]:key==='auto'?input.checked:Number(input.value)});adaptive.configure(p);onSetting(p);showStatus();onRuntime('workload-setting',{phase:key,code:String(p[key])});});}
  adaptive.configure(preferences.value);
  // A bounded 1-second controller runs independently of rendering/vision/LLM.
  let budgetAt = performance.now();
  const budgetTimer=setInterval(()=>{const at=performance.now(),heap=performance.memory;adaptive.sample({loopDelayMs:Math.max(0,at-budgetAt-1000),renderBudgetMs:1000/Math.max(1,renderProfile().renderFPS),completion:completion(),memoryRatio:heap?.jsHeapSizeLimit>0?heap.usedJSHeapSize/heap.jsHeapSizeLimit:null});budgetAt=at;},1000);
  const hide = () => { adaptive.setHidden(true); }, show = () => { adaptive.setHidden(document.hidden); budgetAt = performance.now(); };
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', show);
  return {
    scheduler, adaptive, preferences, renderProfile, maxPixelRatio, showStatus,
    /** Stops the 1-second controller and its page listeners (issue 656: made twice, the old one kept running). */
    dispose() { clearInterval(budgetTimer); window.removeEventListener?.('pagehide', hide); window.removeEventListener?.('pageshow', show); },
    // The pixel ratio to draw at now.
    pixelRatio: () => Math.min(window.devicePixelRatio || 1, powerSaving() ? 1 : iosWeb ? 1.25 : 1.75) * adaptive.caps.pixelScale,
  };
}
