// 呼吸與微動 (the person, 2026-12-15: 「人體動作還是僵硬」 → 「做 1 和 2」). Measured before: 52 % of the lessons'
// time not one joint moved, a statue in every hold. A standing person breathes and keeps her balance all the time.
// Laid on top of whatever pose she has, on the real clock (she breathes when the lesson is paused too):
//   breath  the chest rises and opens a little, the shoulders lift with it, about 4.5 s a breath
//   balance the pelvis rolls slowly from one leg to the other; the waist turns back the same, so the chest stays
//   head    a slow small drift and nod, never two the same (two periods that do not repeat together)
// All under 3°: the camera's comparison of joint angles (tolerances of 10° and more) does not notice it.
// Twice as much as the first version (the person, 2026-12-15: 「明顯一點」), still under 3°.
export const LIFE = Object.freeze({ breathS: 4.5, chestDeg: 2.4, shoulderDeg: 2.0, balanceS: 7.3, hipDeg: 1.4, headTurnDeg: 1.8, headNodDeg: 1.2 });
const RAD = Math.PI / 180, wave = (t, period, phase = 0) => Math.sin(2 * Math.PI * t / period + phase);

/** The small motions at time t (seconds): angles in radians, for the rig to lay on. */
export function lifeAt(t, life = LIFE) {
  const breath = wave(t, life.breathS), inhale = (breath + 1) / 2;
  return {
    chest: life.chestDeg * RAD * inhale,
    shoulders: life.shoulderDeg * RAD * inhale,
    hips: life.hipDeg * RAD * wave(t, life.balanceS, .7),
    headTurn: life.headTurnDeg * RAD * wave(t, 9.1, 1.3),
    headNod: life.headNodDeg * RAD * (.6 * wave(t, 6.7, 2.1) + .4 * breath),
  };
}

/** The clock it runs on: seconds, real time (performance.now). */
export const lifeClock = () => (Number.isFinite(globalThis.__yoga2LifeTime) ? globalThis.__yoga2LifeTime : (globalThis.performance?.now?.() ?? Date.now()) / 1000); // __yoga2LifeTime: a recording sets the clock (checks)
