// A show written as a list (src/buildings/README.md): her poses at their seconds, the shots, the captions and what is
// said, and the things she uses. This file makes it move: she eases from pose to pose, steps when she goes somewhere,
// flies a true arc when she jumps, turns the short way round, and the camera keeps her in an upright phone's picture.
// What a show must give the app is docs/PLAY_LEVELS.md's contract; story() gives it.
//   story({ id, venue, name, keys, parts, poses?, props?, music? })
//   keys   [at(second, 'pose', { x, z, face, on, jump }), …]   0 to 30 s. x, z metres on the venue's floor, face degrees (0: to
//          the camera side, +z; 90: to her left, +x), on: the height she stands on, jump: she is in the air on the way here.
//          ride (1.8): she is carried there, sitting or standing on something that moves (a boat, a ring down a slide, a jet ski):
//          any speed a thing she rides can go, up and down without jumping, and her legs take no steps. Not kept for the next key.
//          What a key does not say stays as in the key before.
//   parts  [{ from, caption, say, camera: { at: [x, y, z], look: [x, y, z] | 'her', follow, wide } }, …]   the first from 0.
//          look 'her': at her, wherever she is. follow: at is measured from her. wide: degrees of view (40).
//          eyes: true (1.7): from her own eyes (the app puts the camera before her face), at look, or none: straight ahead.
//   props  ({ THREE, group, hand, where }) => ({ update(second) {} })   things added to group, freed by themselves.
//          grip (the app's own shows): palm('left') → { at, facing }, where a small thing lies in her hand; both(at, r, k, cup): her two palms go
//          to the sides of a round thing there (hands.js).
import { POSES } from './poses.js?v=0.21.34';
import { performer, AIR } from './perform.js?v=0.21.34';
import { keyPosesOf } from './key-poses.js?v=0.21.34';

export const SECONDS = 30;
export { AIR };
export const at = (t, pose, where = {}) => Object.freeze({ t, pose, ...where });

/** The keys with everything each one left unsaid, taken from the one before; turns go the short way round. */
export function fillKeys(keys) {
  let last = { x: 0, z: 0, face: 0, on: 0 };
  return keys.map(k => {
    const face = k.face == null ? last.face : last.face + (((k.face - last.face + 180) % 360) + 360) % 360 - 180;
    last = { x: k.x ?? last.x, z: k.z ?? last.z, on: k.on ?? last.on, face };
    return Object.freeze({ t: k.t, pose: k.pose, jump: Boolean(k.jump), ride: Boolean(k.ride), ...last });
  });
}

export function story({ id, venue, name, keys, parts, poses = {}, props = null, music = null }) {
  const POSE = Object.freeze({ ...POSES, ...poses }), KEYS = Object.freeze(fillKeys(keys)), PARTS = Object.freeze(parts.map(Object.freeze));
  return {
    id, venue, name, seconds: SECONDS, assets: Object.freeze({ audio: id }), music,
    story: Object.freeze({ keys: KEYS, parts: PARTS, poses: POSE }),
    get keyPoses() { return keyPosesOf(KEYS, SECONDS); },
    says: Object.freeze(PARTS.filter(p => p.say).map(p => [p.from + .2, p.say])),
    async build({ THREE, rig }) {
      const on = performer({ THREE, rig, POSE, props }), frame = on.moves({ KEYS, PARTS, name });
      return { frame: (second, aspect) => frame(Math.min(Math.max(0, second), SECONDS - 1e-3), aspect), dispose: on.dispose };
    },
  };
}
