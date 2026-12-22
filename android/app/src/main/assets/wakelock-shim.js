// Page side of Android's screen staying awake (#1663): a navigator.wakeLock that forwards to the app (Yoga2AwakeNative,
// the window's FLAG_KEEP_SCREEN_ON). The page asks only while a lesson or a show plays (src/devices/display/awake.js);
// before, the app kept the screen on all the time, also on the map and after a pause. As a browser does, a lock is let go
// when the page is hidden; awake.js asks again when it is back.
(() => {
  const native = window.Yoga2AwakeNative;
  if (!native || !window.navigator) return;
  const held = new Set();
  const tell = () => { try { native.keep(held.size > 0); } catch { /* the app is closing */ } };
  class AppWakeLockSentinel {
    constructor() { this.type = 'screen'; this.released = false; this.onrelease = null; this._listeners = new Set(); }
    addEventListener(type, fn) { if (type === 'release' && typeof fn === 'function') this._listeners.add(fn); }
    removeEventListener(type, fn) { if (type === 'release') this._listeners.delete(fn); }
    release() {
      if (this.released) return Promise.resolve();
      this.released = true; held.delete(this); tell();
      const event = { type: 'release', target: this };
      for (const fn of [this.onrelease, ...this._listeners]) { try { fn?.call(this, event); } catch (error) { setTimeout(() => { throw error; }); } }
      return Promise.resolve();
    }
  }
  const wakeLock = {
    request(type = 'screen') {
      if (type !== 'screen') return Promise.reject(new TypeError(`wake lock type ${type}`));
      if (window.document?.visibilityState === 'hidden') return Promise.reject(Object.assign(new Error('the page is hidden'), { name: 'NotAllowedError' }));
      const lock = new AppWakeLockSentinel(); held.add(lock); tell();
      return Promise.resolve(lock);
    },
  };
  Object.defineProperty(window.navigator, 'wakeLock', { value: wakeLock, configurable: true });
  // #1745: a new page holds no lock: a page reloaded in a lesson left the last page's keep-screen-on (the iPhone and Mac apps
  // tell their window once on a new page; so does this).
  tell();
  window.document?.addEventListener?.('visibilitychange', () => { if (window.document.visibilityState === 'hidden') for (const lock of [...held]) lock.release(); });
})();
