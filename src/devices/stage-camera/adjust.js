// The person's camera adjustment during a show (issue 332: 「表演也要可以改變相機角度」; issue 305: 「把程式的
// 調整加上人的調整，手指上滑是調多少，zoom in 多少，人的調整換場景時就歸零」). The show keeps directing
// its own shots; one finger left/right turns around the point it looks at, up/down raises or lowers
// the camera, two fingers (or the wheel) take it farther. The adjustment is added on every shot of the
// show and goes back to zero for the next show; a double tap clears it.
import { zoomShot } from './director.js?v=0.17.105';
export const SHOW_ADJUST = Object.freeze({ zoomMin: 0.5 /* up to twice as close; it was 1 (issue 341) until 2026-12-14: 「都可以再zoom in 一點」 */, zoomMax: 4, degPerPx: 0.2 /* 0.4 until 2026-12-15: 「觸控不要那麼靈敏！慢慢移！」 */, upMinDeg: -5, upMaxDeg: 85 });
const RAD = Math.PI / 180;

// The one place that keeps what the person changed (issue 710: 「程式給一個、人給一個相加，人的調整是累積的…換場景的
// 時候要 reset 人的設定值」): degrees turned, degrees up, times the distance. The lesson, the map and a show add to
// this same value and lay it over their own shot; a new scene sets it back to nothing. Nobody keeps a copy.
export function createPersonAdjust() {
  let value = { turnDeg: 0, upDeg: 0, zoom: 1 }, shownUp = null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    get value() { return { ...value }; },
    get none() { return !value.turnDeg && !value.upDeg && value.zoom === 1; },
    /** A bit more on top of what is there. zoom multiplies. */
    add({ turnDeg = 0, upDeg = 0, zoom = 1 } = {}, { zoomMin = 0, zoomMax = Infinity } = {}) {
      // A shot near its highest or lowest shows less than was asked; the next swipe goes on from what is seen, so
      // a swipe back answers at once.
      const up = shownUp ?? value.upDeg;
      const turn = (((value.turnDeg + turnDeg + 180) % 360) + 360) % 360 - 180;
      value = { turnDeg: turn, upDeg: upDeg ? up + upDeg : value.upDeg, zoom: clamp(value.zoom * zoom, zoomMin, zoomMax) };
      if (upDeg) shownUp = null;
      return this.value;
    },
    /**
     * The program's shot (pos, target) with the person's change on it: { pos, target }. Coming near, it aims at eyeY
     * and comes level with it (director.js zoomShot). withZoom false: the caller did the distance.
     */
    apply(pos, target, { withZoom = true, eyeY = null, upMinDeg = SHOW_ADJUST.upMinDeg, upMaxDeg = SHOW_ADJUST.upMaxDeg } = {}) {
      if (withZoom) ({ pos, target } = zoomShot(pos, target, value.zoom, eyeY));
      const o = pos.map((v, i) => v - target[i]), d = Math.hypot(...o) || 1e-6, r = d;
      const own = Math.asin(clamp(o[1] / r, -1, 1)) / RAD, el = value.upDeg ? clamp(own + value.upDeg, Math.min(own, upMinDeg), Math.max(own, upMaxDeg)) : own;
      shownUp = el - own;
      const az = Math.atan2(o[0], o[2]) + value.turnDeg * RAD, e = el * RAD;
      return { pos: [target[0] + d * Math.cos(e) * Math.sin(az), target[1] + d * Math.sin(e), target[2] + d * Math.cos(e) * Math.cos(az)], target: [...target] };
    },
    /** The shot that looks like this one once the person's change is on it (a view put by a command, the person's kept). */
    without(pos, target) {
      const o = pos.map((v, i) => v - target[i]), r = Math.hypot(...o) || 1e-6, d = r / value.zoom;
      const az = Math.atan2(o[0], o[2]) - value.turnDeg * RAD, e = clamp(Math.asin(clamp(o[1] / r, -1, 1)) - value.upDeg * RAD, -89 * RAD, 89 * RAD);
      return [target[0] + d * Math.cos(e) * Math.sin(az), target[1] + d * Math.sin(e), target[2] + d * Math.cos(e) * Math.cos(az)];
    },
    /** A new scene, or a double tap. */
    reset() { value = { turnDeg: 0, upDeg: 0, zoom: 1 }; shownUp = null; },
  };
}
