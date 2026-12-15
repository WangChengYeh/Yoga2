// The person's camera adjustment during a show (issue 332: 「表演也要可以改變相機角度」; issue 305: 「把程式的
// 調整加上人的調整，手指上滑是調多少，zoom in 多少，人的調整換場景時就歸零」). The show keeps directing
// its own shots; one finger left/right turns around the point it looks at, up/down raises or lowers
// the camera, two fingers (or the wheel) take it farther. The adjustment is added on every shot of the
// show and goes back to zero for the next show; a double tap clears it.
export const SHOW_ADJUST = Object.freeze({ zoomMin: 0.5 /* up to twice as close; it was 1 (issue 341) until 2026-12-14: 「都可以再zoom in 一點」 */, zoomMax: 4, degPerPx: 0.2 /* 0.4 until 2026-12-15: 「觸控不要那麼靈敏！慢慢移！」 */, upMinDeg: -5, upMaxDeg: 85 });
const RAD = Math.PI / 180;

// The show's shot (pos, target) turned and pulled back by the adjustment.
export function adjustShot(pos, target, { turnDeg = 0, upDeg = 0, zoom = 1 } = {}) {
  const o = pos.map((v, i) => v - target[i]), r = Math.hypot(...o) || 1e-6;
  const az = Math.atan2(o[0], o[2]) + turnDeg * RAD;
  const el = Math.max(SHOW_ADJUST.upMinDeg * RAD, Math.min(SHOW_ADJUST.upMaxDeg * RAD, Math.asin(Math.max(-1, Math.min(1, o[1] / r))) + upDeg * RAD));
  const d = r * zoom;
  return [target[0] + d * Math.cos(el) * Math.sin(az), target[1] + d * Math.sin(el), target[2] + d * Math.cos(el) * Math.cos(az)];
}
