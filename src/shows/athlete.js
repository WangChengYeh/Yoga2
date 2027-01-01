// 運動場's show: the floor routine from the Avatar demo (timeline in athlete/timeline.js), on the
// Yoga2 coach through show-rig.js. The contract (docs/PLAY_LEVELS.md): build({ THREE, rig }) →
// { frame(s, aspect) → { camera, caption, banner }, dispose }.
import { POSE, KEYS, CAPS, routine, makeShots, cutAt, SECONDS, CUTS, MEET, EVENT, SCORE, TIMES } from './athlete/timeline.js?v=0.21.19';
import { eyesAhead } from '../show-kit/head-up.js?v=0.21.19';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.19';

export default {
  id: 'athlete', venue: 'arena', name: '地板動作', seconds: SECONDS, cuts: CUTS,
  get keyPoses() { return keyPosesOf(KEYS, SECONDS, cutAt); },
  // Music and effects of the Avatar demo (public/shows/athlete/audio.mp3, scripts/pack-shows.mjs).
  assets: Object.freeze({ audio: 'athlete' }),
  // The announcer, spoken on the device at these routine seconds (the demo's recorded lines, in Chinese).
  says: Object.freeze([[0.4, '現在進行地板項目：Luna。'], [57.3, '十四點三三三分！']]),
  async build({ THREE, rig }) {
    const POSE_Q = rig.compile(POSE);
    const ease = u => u * u * u * (u * (u * 6 - 15) + 10), soft = u => u * u * (3 - 2 * u);
    // Avatar's flights(): the airborne parts, hip heights at take-off and landing, a parabola between.
    const FLIGHTS = [];
    const h = k => { const K = KEYS[k]; return rig.stand(POSE_Q, K.pose, K.pose, 0, K.x, K.z, K.yaw, K.p, K.tw); };
    for (let i = 1; i < KEYS.length; i++) {
      if (!KEYS[i].fly) continue;
      let j = i; const run = KEYS[i].pose.startsWith('run') || KEYS[i].pose === 'hurdle' || KEYS[i].pose === 'reach';
      while (!run && j + 1 < KEYS.length && KEYS[j + 1].fly && !(KEYS[j].pose === 'plie') && !(KEYS[j + 1].pose.startsWith('run'))) j++;
      FLIGHTS.push([KEYS[i - 1].t, KEYS[j].t, h(i - 1), h(j)]); i = j;
    }
    const hips = new THREE.Vector3(), head = new THREE.Vector3();
    // Avatar's applyAt(t): the pose at routine time t; returns the caption.
    function applyAt(t) {
      let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
      const B = KEYS[i + 1], A = { ...KEYS[i], ...(KEYS[i].after || {}) }, lin = Math.min(1, Math.max(0, (t - A.t) / Math.max(1e-6, B.t - A.t)));
      const u = B.smooth ? ease(lin) : B.t - A.t > .16 ? soft(lin) : lin, w = B.smooth ? ease(lin) : lin, mix = k => A[k] + (B[k] - A[k]) * w;
      const spin = B.yaw - A.yaw, yaw = A.yaw + spin * (Math.abs(spin) > 300 ? soft(lin) : w);
      let y = rig.stand(POSE_Q, A.pose, B.pose, u, mix('x'), mix('z'), yaw, mix('p'), mix('tw'));
      const f = FLIGHTS.find(F => t >= F[0] && t < F[1]);
      if (f) { const T = f[1] - f[0], s = (t - f[0]) / T; y = Math.max(y, f[2] + (f[3] - f[2]) * s + 4.905 * T * T * s * (1 - s)); }
      rig.lift(y);
      if (!f) eyesAhead(rig); // issue 617: standing, her eyes look ahead, not at the ceiling
      rig.where('Hips', hips); rig.where('Head', head); head.y += .07;
      return CAPS.find(c => t >= c[0] && t < c[1])?.[2] || '';
    }
    const SHOTS = makeShots(head);
    return {
      // s: seconds into the 30 s show; aspect: the view's width / height.
      frame(s, aspect) {
        const t = cutAt(Math.min(s, SECONDS - 1e-3)), caption = applyAt(routine(t));
        let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1][0]) i++;
        const c = SHOTS[i][1](t - SHOTS[i][0], hips);
        // Yoga2: upright phones look at her where the landscape shot looks past her (the opening
        // crane, the pull-out to the scoreboard).
        if (aspect < 1 && (i === 0 || i === SHOTS.length - 1)) c.look = [hips.x, Math.max(1, hips.y), hips.z];
        const rt = routine(t), banner = t < 4 ? `${MEET}\n${EVENT}` : t >= 57.2 ? `${EVENT}  ${SCORE}` : rt !== t && t < TIMES.REPLAY1 ? 'REPLAY' : '';
        // The hall: board and confetti follow the film's time; flashes and cheering at the big moments.
        const busy = [TIMES.t1, TIMES.t3, TIMES.t4, TIMES.t5].some(k => t > k - 2.5 && t < k + 1) || t > 56;
        return { camera: c, caption, banner, venue: { t, busy, at: hips } };
      },
      dispose() {},
    };
  },
};
