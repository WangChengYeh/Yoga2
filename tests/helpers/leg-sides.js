// How far a leg's two sides stand from its bone, all the way down, in an outline seen from the front (ChengYeh, 2026-12-29: 「整個外形要全部跟真人比對過」,
// not one spot after another). The same steps measure the coach and the real women whose outlines are in real-outlines.js, so what
// marks her would mark them too: tests/leg-sides.test.js keeps every one of them inside every limit here.
const cross = (a, b, p, d) => { const ex = b[0] - a[0], ey = b[1] - a[1], det = d[0] * -ey + ex * d[1]; if (Math.abs(det) < 1e-9) return null; const wx = a[0] - p[0], wy = a[1] - p[1], t = (wx * -ey + ex * wy) / det, s = (d[0] * wy - d[1] * wx) / det; return s >= 0 && s <= 1 && t > 0 ? t : null; };
/** From a point inside the outline, the way d: how far to the skin. */
export function toSkin(ring, p, d) { let best = Infinity; for (let i = 0; i < ring.length; i++) { const t = cross(ring[i], ring[(i + 1) % ring.length], p, d); if (t !== null && t < best) best = t; } return best; }
export const SHARES = Object.freeze(Array.from({ length: 19 }, (_, i) => (i + 1) / 20));
/** The thigh from hip to knee at SHARES of its length: { out, in } in the outline's millimetres. within: any point between the legs. */
export function sides(ring, from, to, within) {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]), u = [(to[0] - from[0]) / l, (to[1] - from[1]) / l]; let n = [-u[1], u[0]]; if (n[0] * (within[0] - from[0]) + n[1] * (within[1] - from[1]) < 0) n = [-n[0], -n[1]];
  const at = SHARES.map((f) => [from[0] + u[0] * l * f, from[1] + u[1] * l * f]); return { out: at.map((p) => toSkin(ring, p, [-n[0], -n[1]])), in: at.map((p) => toSkin(ring, p, n)) };
}
/** How much thinner the outside of a thigh is by the hip (the first third) than at its fullest halfway down, %. A real one folds there, but it is no waist.
 *  Nothing where the outline is not the thigh's own (further than WIDE from the bone: the belly or an arm is in front of it). */
const WIDE = 130;
export function thinnest(out) { const top = out.slice(0, 6), half = out.slice(7, 11); return Math.max(...half) > WIDE ? undefined : Math.max(0, 100 * (1 - Math.min(...top) / Math.max(...half))); }
/** The steepest step inwards of a side, over this many places. */
export function drop(line, over = 3) { let most = { mm: 0 }; for (let i = over; i < line.length; i++) { const mm = line[i - over] - line[i]; if (mm > most.mm) most = { mm, i }; } return most; }
/** The steepest step in, mm over 63 mm, down the outer hip and the upper half of the thigh: a hump over a crease. Nothing where the belly or an arm is in front. */
export const hump = (out) => (Math.max(...out.slice(0, 11)) > WIDE ? undefined : drop(out.slice(0, 10)).mm);
/** A knob on the outer hip, from 60 mm above the joint down to under half of the thigh: the most a place stands out past the straight line between the outline 44 mm before and 44 mm after it, mm.
 *  The other measures here start at the joint: on 2026-12-29 a corner 3 cm above it went by them all (issue 2949). */
export function knob(ring, hip, knee, within) {
  const l = Math.hypot(knee[0] - hip[0], knee[1] - hip[1]), u = [(knee[0] - hip[0]) / l, (knee[1] - hip[1]) / l]; let n = [-u[1], u[0]]; if (n[0] * (within[0] - hip[0]) + n[1] * (within[1] - hip[1]) > 0) n = [-n[0], -n[1]];
  const line = [], k = 22; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = line.rest ?? 0; for (; s < d; s += 2) line.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]); line.rest = s - d; }
  let most = 0; line.forEach((p, i) => { const out = (p[0] - hip[0]) * n[0] + (p[1] - hip[1]) * n[1], along = (p[0] - hip[0]) * u[0] + (p[1] - hip[1]) * u[1]; if (out < 20 || along < -60 || along > .45 * l) return;
    const a = line[(i - k + line.length) % line.length], b = line[(i + k) % line.length], c = [b[0] - a[0], b[1] - a[1]], w = Math.hypot(...c) || 1; let q = [-c[1] / w, c[0] / w]; if (q[0] * n[0] + q[1] * n[1] < 0) q = [-q[0], -q[1]];
    most = Math.max(most, (p[0] - a[0]) * q[0] + (p[1] - a[1]) * q[1]); });
  return most;
}
