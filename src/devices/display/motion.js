// The person's 「減少動態效果」 (prefers-reduced-motion, #1600): the one place that reads it. With it on, the camera cuts to a new
// shot instead of gliding (coach/roam/play-mode.js), the taxi drives three times as fast and stands at a stop for a moment
// only (coach/roam/taxi-ride.js), and the page's own transitions and animations end at once (style.css).
export const QUICKER = 3;
export function reducedMotion(win = globalThis) {
  try { return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
}
