// Page side of the phone's heat (#2262): window.__yoga2Heat is 'normal', 'fair', 'serious' or 'critical', and an 'app-heat'
// event (detail.level) tells of it, as in every app. This is the start of a page: the level is there before any of the
// page's code runs, and the event comes when it has loaded. Each change after that comes from HeatBridge.java.
(() => {
  const native = window.Yoga2HeatNative;
  if (!native) return;
  const level = () => { try { return native.level() || undefined; } catch { return undefined; /* the app is closing */ } };
  window.__yoga2Heat = level();
  window.addEventListener('load', () => {
    const now = level() || window.__yoga2Heat;
    if (!now) return;   // a phone that does not say
    window.__yoga2Heat = now;
    window.dispatchEvent(new CustomEvent('app-heat', { detail: { level: now } }));
  }, { once: true });
})();
