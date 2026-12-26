// 顯示卡・步調 (docs/MODULES.md): how fast the 3D is drawn and how the phone's work is shared between the 3D, the
// camera's pose model and the AI. One place owns the scheduler, the automatic load control, the person's settings
// (⋯ menu: FPS, AI wait, factors) and the pixel ratio; the rest of the program asks it.
import { frontOf } from '../display/front.js?v=0.20.101';
import { performancePreferences } from './policy.js?v=0.20.101';
import { WorkloadScheduler } from './scheduler.js?v=0.20.101';
import { DualWorkload } from './budget.js?v=0.20.101';
import { el } from '../display/dom.js?v=0.20.101';

/**
 * powerSaving(): the person's 省電模式. iosWeb: an iPhone / iPad web page (fewer pixels leave the AI room, issue 372).
 * onChange(): the automatic control changed a factor. onSetting(preferences): the person changed a setting.
 * onTask(name, start, end): a timing for the task log. completion(): the GPU's own timing of the last frames.
 * place(): the level's phase (map, enter, show, lesson …); a load is not counted as a busy phone (budget.js, #2145).
 */
/**
 * When to draw the 3D: the browser calls each screen refresh (60 or 120 times a second, or fewer when a frame takes longer);
 * a frame is drawn once its interval has come, on a steady beat (a call a little late makes the next one that much sooner).
 * frames: the record the debug bundle carries (issue 1255, 「Camera 會卡頓」: the bundle had no frame gaps, so a stutter could
 * only be guessed from task times): draws, calls turned away, gaps between draws, the long ones with their time.
 */
export function frameGate() {
  let last = -Infinity, drawn = 0, skipped = 0, prev = null, worst = 0;
  const GAPS = [40, 60, 100, 250], gaps = [0, 0, 0, 0, 0], second = [], long = [];
  return {
    due(now, fps) {
      const interval = 1000 / Math.max(1, fps);
      if (now - last < interval) { skipped++; return false; }
      last = Number.isFinite(last) ? now - (now - last) % interval : now;
      if (prev !== null) { const gap = now - prev, i = GAPS.findIndex(g => gap < g); gaps[i < 0 ? GAPS.length : i]++; worst = Math.max(worst, gap); if (gap >= 100) { long.push([Math.round(now), Math.round(gap)]); if (long.length > 20) long.shift(); } }
      prev = now; drawn++;
      const s = Math.floor(now / 1000); if (second.at(-1)?.s === s) second.at(-1).n++; else { second.push({ s, n: 1 }); if (second.length > 30) second.shift(); }
      return true;
    },
    get frames() { return { drawn, skipped, worstGapMs: Math.round(worst), gapsMs: Object.fromEntries(['<40', '40-60', '60-100', '100-250', '>=250'].map((k, i) => [k, gaps[i]])), perSecond: second.slice(0, -1).map(x => x.n), long: long.map(x => [...x]) }; },
  };
}

export function createPacing({ document, window, powerSaving = () => false, iosWeb = false, onRuntime = () => {}, onTask = () => {}, onChange = () => {}, onSetting = () => {}, completion = () => null, place = () => null, heat = null }) {
  const preferences = performancePreferences();
  const gate = frameGate();
  const adaptive = new DualWorkload({ place, onChange: d => { onRuntime('workload', { phase: 'factor-change', code: `cpu-${d.cpuFactor}-gpu-${d.gpuFactor}` }); onChange(d); showStatus(); } });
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
  // The phone's own word for how hot it is (issue 2262); null on the web.
  const unheated = heat?.on(level => { onRuntime('heat', { phase: level }); adaptive.setHeat(level); });
  // A bounded 1-second controller runs independently of rendering/vision/LLM.
  let budgetAt = performance.now();
  const budgetTimer=setInterval(()=>{const at=performance.now(),heap=performance.memory;adaptive.sample({loopDelayMs:Math.max(0,at-budgetAt-1000),renderBudgetMs:1000/Math.max(1,renderProfile().renderFPS),completion:completion(),memoryRatio:heap?.jsHeapSizeLimit>0?heap.usedJSHeapSize/heap.jsHeapSizeLimit:null});budgetAt=at;},1000);
  const hidden = on => { scheduler.setHidden(on); adaptive.setHidden(on); if (!on) budgetAt = performance.now(); };
  const unwatch = frontOf(document, window).on({ away: () => hidden(true), back: () => hidden(false) });
  return {
    scheduler, adaptive, preferences, renderProfile, maxPixelRatio, showStatus,
    /** due(now): draw the 3D this refresh (at the frame rate renderProfile gives); frames: its record for the debug bundle. */
    due: now => gate.due(now, renderProfile().renderFPS), get frames() { return gate.frames; },
    /** Stops the 1-second controller and its page listeners (issue 656: made twice, the old one kept running). */
    dispose() { clearInterval(budgetTimer); unwatch(); unheated?.(); },
    // The pixel ratio to draw at now.
    pixelRatio: () => Math.min(window.devicePixelRatio || 1, powerSaving() ? 1 : iosWeb ? 1.25 : 1.75) * adaptive.caps.pixelScale,
    // #1593: the key light's shadow map, 'low' (1024²) or 'high' (2048²). Low on a phone (an iPhone, a touch screen, a device
    // with 4 GB or less), in power saving, and when the load controller has lowered the picture; high only on a big computer.
    shadow: () => powerSaving() || iosWeb || adaptive.caps.pixelScale < 1 || (window.navigator?.deviceMemory ?? 8) <= 4
      || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) ? 'low' : 'high',
  };
}
