// 健身房's show: the yoga teacher's class from the Avatar demo (timeline in yoga/timeline.js), on the
// Yoga2 coach through show-rig.js: greeting, side bends, forward and back bends, twists, warrior,
// tree, balance, little jumps. The camera swings slowly round her and closes in on her face in the
// demo's head shots. Ported from WangChengYeh/Avatar demo/yoga_gym.js @ fdd5300 (applyAt, cameraAt).
import { POSE, KEYS, CLOSE, CUES, CUTS, SECONDS, cutAt } from './yoga/timeline.js?v=0.21.15';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.15';

const ease = u => u * u * u * (u * (u * 6 - 15) + 10);
// The caption is the last cue said in the same played piece: a cue from a part that was cut
// out never stays on screen (the person, 2026-12-12: T 字站姿 under 「吸氣，後彎」).
const cueAt = t => {
  const [from] = CUTS.find(([a, b]) => t >= a && t < b) || [t];
  let c = ''; for (const [at, text] of CUES) if (at >= from && at <= t) c = text; return c;
};
const SWAY = .5, DIST = 4.0;

export default {
  id: 'yoga', venue: 'gym', name: '瑜伽教練', seconds: SECONDS, cuts: CUTS,
  get keyPoses() { return keyPosesOf(KEYS, SECONDS, cutAt); },
  assets: Object.freeze({ audio: 'yoga' }),
  // The teacher's cues, spoken on the device at the class's own seconds (only those in the 30 s played).
  says: Object.freeze(CUES.filter(([at]) => CUTS.some(([a, b]) => at >= a && at < b - .5))),
  async build({ THREE, rig }) {
    const POSE_Q = rig.compile(POSE), head = new THREE.Vector3();
    function applyAt(t) {
      let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
      const [t0, a, la = 0] = KEYS[i], [t1, b, lb = 0] = KEYS[i + 1];
      const u = ease(Math.min(1, Math.max(0, (t - t0) / Math.max(1e-6, t1 - t0))));
      rig.lift(rig.stand(POSE_Q, a, b, u, 0, 0, 0) + la + (lb - la) * u);
      return u < .5 ? POSE[a].name : POSE[b].name;
    }
    return {
      frame(s, aspect) {
        const t = cutAt(Math.min(s, SECONDS - 1e-3)), name = applyAt(t);
        // The room is three-dimensional: the camera swings slowly to either side.
        const az = SWAY * Math.sin(2 * Math.PI * t / 24), dist = DIST - .15 * Math.sin(2 * Math.PI * t / 30), h = 1.4 + .08 * Math.sin(2 * Math.PI * t / 17);
        let z = 0; for (const [a, b] of CLOSE) z = Math.max(z, ease(Math.min(1, Math.max(0, Math.min(t - a, b - t) / .9))));
        rig.where('Head', head); head.y += .07;
        // Upright screens: the same width of the room as the demo's 16:9 (a wider lens), head shots a little looser.
        let fov = 38 + (11.5 - 38) * z;
        if (aspect < 1) fov = Math.min(65, fov * (1.5 - .2 * z));
        return {
          camera: { pos: [Math.sin(az) * dist, h, Math.cos(az) * dist], look: [head.x * z, 1.0 + (head.y - 1.0) * z, head.z * z], fov },
          caption: cueAt(t), banner: cueAt(t) && cueAt(t).includes(name) ? '' : name, venue: { t },
        };
      },
      dispose() {},
    };
  },
};
