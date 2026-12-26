// Changes of the person's joints for a test of a lesson's pose (lesson-camera.js `move`): metres, x to their left.
const deg = Math.PI / 180;
/** The phone stands to one side of her. */
export const aside = (angle) => (p) => { const c = Math.cos(angle * deg), s = Math.sin(angle * deg); for (const i in p) if (p[i]) p[i] = [p[i][0] * c + p[i][2] * s, p[i][1], p[i][2] * c - p[i][0] * s]; };
let seed = 7; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
/** The camera's own error: each joint up to this far (m) off, another way in every reading. */
export const shaky = (by) => (p) => { for (const i in p) if (p[i]) for (const k of [0, 1]) p[i][k] += (chance() - .5) * 2 * by; };
/** The other foot in front: the whole pose the other way round, left for right. */
export const otherWay = (p) => { const was = { ...p }; for (const i in was) { const n = Number(i), o = n === 0 ? 0 : n % 2 ? n + 1 : n - 1; if (was[o]) p[n] = [-was[o][0], was[o][1], was[o][2]]; } };
