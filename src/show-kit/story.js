// A show written as a list (src/buildings/README.md): her poses at their seconds, the shots, the captions and what is
// said, and the things she uses. This file makes it move: she eases from pose to pose, steps when she goes somewhere,
// flies a true arc when she jumps, turns the short way round, and the camera keeps her in an upright phone's picture.
// What a show must give the app is docs/PLAY_LEVELS.md's contract; story() gives it.
//   story({ id, venue, name, keys, parts, poses?, props?, music? })
//   keys   [at(second, 'pose', { x, z, face, on, jump }), …]   0 to 30 s. x, z metres on the venue's floor, face degrees (0: to
//          the camera side, +z; 90: to her left, +x), on: the height she stands on, jump: she is in the air on the way here.
//          What a key does not say stays as in the key before.
//   parts  [{ from, caption, say, camera: { at: [x, y, z], look: [x, y, z] | 'her', follow, wide } }, …]   the first from 0.
//          look 'her': at her, wherever she is. follow: at is measured from her. wide: degrees of view (40).
//   props  ({ THREE, group, hand, where }) => ({ update(second) {} })   things added to group, freed by themselves.
import { POSES } from './poses.js?v=0.17.100';
import { disposeTree } from './dispose.js?v=0.17.100';
import { eyesAhead } from './head-up.js?v=0.17.100';

export const SECONDS = 30, AIR = 'leap';
export const at = (t, pose, where = {}) => Object.freeze({ t, pose, ...where });
const FREE = new Set(['stand', 'step', 'step2']); // her arms swing as she walks; in any other pose they have something to do
const ease = u => u * u * (3 - 2 * u), clamp = u => Math.min(1, Math.max(0, u));

/** The keys with everything each one left unsaid, taken from the one before; turns go the short way round. */
export function fillKeys(keys) {
  let last = { x: 0, z: 0, face: 0, on: 0 };
  return keys.map(k => {
    const face = k.face == null ? last.face : last.face + (((k.face - last.face + 180) % 360) + 360) % 360 - 180;
    last = { x: k.x ?? last.x, z: k.z ?? last.z, on: k.on ?? last.on, face };
    return Object.freeze({ t: k.t, pose: k.pose, jump: Boolean(k.jump), ...last });
  });
}

export function story({ id, venue, name, keys, parts, poses = {}, props = null, music = null }) {
  const POSE = Object.freeze({ ...POSES, ...poses }), KEYS = Object.freeze(fillKeys(keys)), PARTS = Object.freeze(parts.map(Object.freeze));
  return {
    id, venue, name, seconds: SECONDS, assets: Object.freeze({ audio: id }), music,
    story: Object.freeze({ keys: KEYS, parts: PARTS, poses: POSE }),
    says: Object.freeze(PARTS.filter(p => p.say).map(p => [p.from + .2, p.say])),
    async build({ THREE, rig }) {
      const Q = rig.compile(POSE), BONES = Object.keys(rig.BONES), q = new THREE.Quaternion(), hips = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
      const heights = new Map(), height = k => { if (!heights.has(k)) heights.set(k, rig.stand(Q, k.pose, k.pose, 0, k.x, k.z, k.face) + k.on); return heights.get(k); };
      const hand = (side = 'both') => side === 'both' ? hand('left').clone().add(hand('right')).multiplyScalar(.5) : rig.where(rig.BONES[side === 'left' ? 'LeftHandMiddle1' : 'RightHandMiddle1'] ? (side === 'left' ? 'LeftHandMiddle1' : 'RightHandMiddle1') : side === 'left' ? 'LeftHand' : 'RightHand', side === 'left' ? a : b);
      const group = new THREE.Group(), world = rig.stage.parent, off = rig.offset(); group.position.set(-off.x, 0, -off.z); world?.add(group);
      const inShow = v => v.clone().add({ x: off.x, y: 0, z: off.z }); // positions are given in the show's own metres
      const things = props?.({ THREE, group, hand: side => inShow(hand(side)), where: bone => inShow(rig.where(bone, new THREE.Vector3())) }) || {};
      let walked = 0;

      function pose(t) {
        let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
        const A = KEYS[i], B = KEYS[i + 1] || A, T = Math.max(1e-6, B.t - A.t), lin = clamp((t - A.t) / T), way = Math.hypot(B.x - A.x, B.z - A.z);
        const u = ease(lin), go = B.jump ? lin : u, mix = k => A[k] + (B[k] - A[k]) * go;
        // In the air: through the leap and into the landing.
        const [from, to, v] = B.jump ? (lin < .5 ? [A.pose, AIR, ease(lin * 2)] : [AIR, B.pose, ease(lin * 2 - 1)]) : [A.pose, B.pose, u];
        // On her feet to another place: steps of half a metre, laid over the two poses in the middle of the way.
        const walking = !B.jump && (way > .25 || Math.abs(B.face - A.face) > 50) ? Math.min(1, Math.sin(Math.PI * lin) * 2.2) : 0;
        walked = walking ? (way > .25 ? go * way / .55 : go * Math.abs(B.face - A.face) / 60) : 0;
        const swings = FREE.has(A.pose) && FREE.has(B.pose), side = Math.sin(walked * Math.PI), s = Math.abs(side) * walking, foot = side >= 0 ? 'step' : 'step2';
        const turn = bone => { q.copy(Q[from][bone]).slerp(Q[to][bone], v); if (s > 1e-3 && /Leg|Arm$/.test(bone) && (swings || !/Arm/.test(bone))) q.slerp(Q[foot][bone], /UpLeg|Leg/.test(bone) ? s : s * .5); return q; };
        const floor = rig.apply(turn, mix('x'), mix('z'), A.face + (B.face - A.face) * go);
        return { A, B, T, lin, floor };
      }
      return {
        frame(second, aspect) {
          const t = Math.min(Math.max(0, second), SECONDS - 1e-3);
          let { A, B, T, lin, floor } = pose(t), y;
          if (B.jump) { const y0 = height(A), y1 = height(B); ({ floor } = pose(t)); y = Math.max(floor + Math.min(A.on, B.on), y0 + (y1 - y0) * lin + 4.905 * T * T * lin * (1 - lin)); }
          else y = floor + A.on + (B.on - A.on) * ease(lin);
          rig.lift(y); if (!B.jump) eyesAhead(rig);
          things.update?.(t);
          const part = PARTS.reduce((p, n) => (t >= n.from ? n : p), PARTS[0]), c = part.camera; rig.where('Hips', hips); const her = inShow(hips);
          const look = c.look === 'her' ? [her.x, Math.max(.9, her.y + .15), her.z] : [...c.look], sway = Math.sin(t * .4) * .12;
          const pos = c.follow ? [her.x + c.at[0] + sway, Math.max(.4, her.y - .95 + c.at[1]), her.z + c.at[2]] : [c.at[0] + sway, c.at[1], c.at[2]];
          const fov = aspect < 1 ? Math.min(62, (c.wide || 40) * 1.35) : c.wide || 40;
          return { camera: { pos, look, fov }, caption: part.caption || '', banner: t < 2.5 ? name : '', venue: { t } };
        },
        dispose() { things.dispose?.(); world?.remove(group); disposeTree(group); },
      };
    },
  };
}
