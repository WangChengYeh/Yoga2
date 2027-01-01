// 看房's show: the guide walks in, waves, the roof lifts to show the plan, then a tour of the living
// room, kitchen, bedroom and bathroom, and the garden at dusk (timeline in house/timeline.js, ported
// from the Avatar demo house.js @ fdd5300). Her lines are spoken on the device and shown as subtitles.
// Not ported: lip-sync (it repaints the coach's material) and the floor-plan overlay and mini-map.
import * as THREE from 'three';
import { L, R, arm, leg, POSE, KEYS, quat, ease, smooth, clamp, where, SHOTS, ROOMS, SECONDS, CUTS, cutAt, SAYS } from './house/timeline.js?v=0.21.16';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.16';

export default {
  id: 'house', venue: 'house', name: '看房', seconds: SECONDS, cuts: CUTS,
  get keyPoses() { return keyPosesOf(KEYS, SECONDS, cutAt); },
  assets: Object.freeze({ audio: 'house' }),
  says: SAYS,
  async build({ rig }) {
    const PQ = rig.compile(POSE);
    const q1 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), head = new THREE.Vector3(), hips = new THREE.Vector3();
    const NAMES = Object.keys(rig.BONES);
    // Avatar house.js applyAt(t): the pose between two keys, the walking gait while she moves,
    // breathing and a little sway; then she stands at where(t).
    function applyAt(t) {
      let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
      const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1], u = ease(clamp((t - t0) / (t1 - t0))), w = where(t), ph = Math.PI * w.d / .58, sn = Math.sin(ph), st = {};
      if (w.v > .001) for (const [s, f] of [[L, 1], [R, -1]]) { const p = f > 0 ? ph : ph + Math.PI, fw = 22 * Math.sin(p), kn = 6 + 46 * Math.max(0, Math.cos(p)) ** 1.6; Object.assign(st, leg(s, fw + 2, kn, { foot: fw - kn * .65 })); Object.assign(st, arm(s, -72, -20 * f * sn, 14 + 10 * Math.max(0, -f * sn), 20)); }
      const out = {};
      for (const n of NAMES) {
        const q2 = new THREE.Quaternion().copy(PQ[a][n]).slerp(PQ[b][n], u);
        if (w.v > .001 && (st[n] || /Spine1$/.test(n))) { const q = st[n] ? quat(st[n]) : quat([[[0, 1, 0], 5 * sn]]); q2.slerp(q3.copy(q), smooth(0, .8, w.v)); }
        if (n === 'Spine1') q2.premultiply(q1.setFromAxisAngle(v1.set(1, 0, 0), .014 * Math.sin(t * 1.9)));
        if (n === 'Neck') q2.premultiply(q1.setFromAxisAngle(v1.set(1, 0, 0), .025 * Math.sin(t * 2.3))).premultiply(q1.setFromAxisAngle(v1.set(0, 1, 0), .05 * Math.sin(t * .9)));
        if (n === 'Spine') q2.premultiply(q1.setFromAxisAngle(v1.set(0, 0, 1), .014 * Math.sin(t * 1.1)));
        if (n === 'RightForeArm' && (a === 'wave' || b === 'wave')) q2.premultiply(q1.setFromAxisAngle(v1.set(0, 0, 1), .26 * Math.sin(t * 9) * (a === b ? 1 : a === 'wave' ? 1 - u : u)));
        out[n] = q2;
      }
      rig.lift(rig.apply(n => out[n], w.x, w.z, w.yaw));
      rig.where('Head', head); head.y += .07; rig.where('Hips', hips);
      return w;
    }
    return {
      frame(s, aspect) {
        const t = cutAt(Math.min(s, SECONDS - 1e-3));
        applyAt(t);
        let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1][0]) i++;
        const c = SHOTS[i][1](t - SHOTS[i][0]);
        // Yoga2: upright phones keep her in the picture (the tour shots look at the rooms).
        if (aspect < 1) {
          const k = .65, world = rig.offset();
          c.look = c.look.map((v, j) => v + ([head.x + world.x, head.y - .25, head.z + world.z][j] - v) * k);
          c.fov = Math.min(70, c.fov * 1.15);
        }
        const room = ROOMS.find(([a, b]) => t >= a && t < b), say = SAYS.find(([a, text], j) => t >= a && t < (SAYS[j + 1]?.[0] ?? 99) && t < a + text.length * .22 + .6);
        return { camera: c, caption: say?.[1] || '', banner: room ? `${room[2]}　${room[3]}` : t < 7 ? '池畔之家　現代平房 126 ㎡' : '', venue: { t } };
      },
      dispose() {},
    };
  },
};
