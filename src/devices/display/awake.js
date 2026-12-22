// 顯示・螢幕不要睡 (docs/MODULES.md; the quality check, 2026-12-21: 「練習中 iPhone 自動鎖定」): while a lesson or a show plays the
// person stands away from the phone and touches nothing, so the screen dimmed and locked after its usual minute and the
// lesson stopped with it. This module holds the screen awake while `set(true)` and lets it go at `set(false)`: nobody else
// asks the system. In the iPhone and Mac apps the app does it (AwakeBridge: iPhone isIdleTimerDisabled, Mac a display-sleep activity);
// Android's app gives the page a navigator.wakeLock (assets/wakelock-shim.js → FLAG_KEEP_SCREEN_ON, #1663), driven like a browser's; a browser is asked for a screen wake
// lock, which it takes back whenever the page is hidden, so it is asked again when the page is back and still playing.
import { frontOf } from './front.js?v=0.19.161';

export function createAwake({ window: win = globalThis.window, document: doc = globalThis.document, onRuntime = () => {} } = {}) {
  const native = win?.webkit?.messageHandlers?.yoga2Awake, locks = win?.navigator?.wakeLock;
  let wanted = false, lock = null, asking = false;
  // #1663: a new page starts with the screen free to lock. A page reloaded (or the web process killed) in the middle of a lesson
  // left the app's 「keep awake」 on, and set(false) did nothing because this page had never wanted it.
  if (native) { try { native.postMessage(false); } catch { /* an older app */ } }
  async function hold() {
    if (!wanted || lock || asking || !locks || doc?.visibilityState === 'hidden') return;
    asking = true;
    try { const got = await locks.request('screen'); if (!wanted) { got.release?.().catch?.(() => {}); } else { lock = got; got.addEventListener?.('release', () => { if (lock === got) lock = null; }); } }
    catch (error) { onRuntime('awake', { phase: 'refused', code: String(error?.name || error).slice(0, 24) }); } // low battery, no permission: the lesson goes on
    finally { asking = false; }
  }
  // Back in front (front.js, the one that listens): the browser took the lock away while hidden.
  const unwatch = doc ? frontOf(doc, win).on({ back: () => void hold() }) : () => {};
  return {
    /** on: something plays that the person watches without touching the screen. */
    set(on) {
      on = Boolean(on); if (on === wanted) return; wanted = on; onRuntime('awake', { phase: on ? 'on' : 'off' });
      if (native) { try { native.postMessage(on); } catch { /* an older app */ } return; }
      if (on) void hold(); else if (lock) { const was = lock; lock = null; was.release?.().catch?.(() => {}); }
    },
    get on() { return wanted; },
    dispose() { this.set(false); unwatch(); },
  };
}
