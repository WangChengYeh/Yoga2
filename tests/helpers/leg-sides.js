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
