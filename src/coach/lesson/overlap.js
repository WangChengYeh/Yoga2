// 關節錯開 (the person, 2026-12-15: 「人體動作還是僵硬，研究一些要怎麼做自然」 → 「做 1 和 2」). Measured before:
// 98 % of the joints started moving on the very same frame, all on one curve (a robot). A body leads with one part
// and the rest follows a moment later, and settles a moment later too (follow-through and overlapping action).
// Here each part of a lesson's pose is taken a little earlier in the lesson: the legs on time, the trunk 0.10 s
// behind, the upper arm 0.03 s, the forearm 0.14 s, and the right side 0.04 s after the left. Only the timing
// changes: a held pose is the same pose, so the camera's comparison in the middle of a hold does not change.
// A little more than the first version (the person, 2026-12-15: 「明顯一點」).
export const LAG = Object.freeze({ fold: .12, lean: .15, twist: .15, depth: .07, arm: .04, forearm: .2, forearmDepth: .2, rightSide: .06 });

const lagOf = path => {
  const [first, last] = [path[0], path.at(-1)];
  const side = first === 'right' ? LAG.rightSide : 0;
  if (first === 'left' || first === 'right') return side + (LAG[last] ?? LAG.arm);
  if (first === 'armAngle') return LAG.arm;
  return LAG[first] ?? 0; // legs, lunge, knee, spread, bounce: on time (her feet hold the ground)
};

/**
 * motion(t) → the same motion with its parts a little behind one another. In the last second of the lesson the lag
 * closes, so every part is back in the standing pose when the lesson ends.
 */
export function overlapped(motion, duration = Infinity) {
  return t => {
    const close = Math.max(0, Math.min(1, duration - t));
    const cache = new Map(), at = d => { const k = Math.round(d * close * 1000); if (!cache.has(k)) cache.set(k, motion(Math.max(0, t - d * close))); return cache.get(k); };
    const base = at(0);
    const walk = (value, path) => {
      if (typeof value === 'number') { const d = lagOf(path); if (!d) return value; let v = at(d); for (const k of path) v = v?.[k]; return typeof v === 'number' ? v : value; }
      if (value && typeof value === 'object' && !Array.isArray(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, [...path, k])]));
      return value;
    };
    return walk(base, []);
  };
}
