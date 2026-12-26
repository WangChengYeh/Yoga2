// 裝置・開發者選項 (#1577, the quality check 2026-12-21: 「正式版看得到開發者工具和開發用語」; App Store review): the menu showed the
// frame-rate cap and CPU/GPU load, forcing the camera/skeleton view open, the AI's context size, the AI's raw failure
// diagnostics and the sound diagnostics. They are for whoever works on the app: shown only with 開發者選項 on. The apps
// start with it off; the web page, where the app is made and checked, with it on. The person's choice is kept.
// The one place that says what is a developer's; the page's look hides them (style.css body.developer-off).
import { inApp } from './index.js?v=0.20.111';
export const DEVELOPER_KEY = 'yoga2.developer.v1';
/** The menu's parts that are a developer's (ids, or a class with a dot). */
export const DEVELOPER_ONLY = Object.freeze(['performance-options', 'task-performance', 'camera-debug-control', '.ai-context-label', 'ai-context-status', 'ai-context-about', 'camera-fps-status', 'camera-fps-about', 'local-ai-details', 'audio-details']);
export function developerOn({ storage = globalThis.localStorage, win = globalThis.window } = {}) {
  let saved = null; try { saved = storage?.getItem(DEVELOPER_KEY); } catch { /* private mode */ }
  return saved === 'on' ? true : saved === 'off' ? false : !inApp(win);
}
/** The switch (#developer-toggle) and the page's look. */
export function setupDeveloper({ document, storage = globalThis.localStorage, win = globalThis.window } = {}) {
  const apply = on => document.body?.classList?.toggle('developer-off', !on);
  const box = document.getElementById?.('developer-toggle');
  const on = developerOn({ storage, win }); apply(on); if (box) box.checked = on;
  box?.addEventListener?.('change', () => { apply(box.checked); try { storage?.setItem(DEVELOPER_KEY, box.checked ? 'on' : 'off'); } catch { /* until the page closes */ } });
  return { get on() { return !document.body?.classList?.contains('developer-off'); } };
}
