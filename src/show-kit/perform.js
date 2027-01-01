// Her body moved by keys: the engine under story() (story.js) and play() (play.js). Not for a building to import.
import { disposeTree } from './dispose.js?v=0.21.31';
import { eyesAhead } from './head-up.js?v=0.21.31';
import { holder } from './hands.js?v=0.21.31';

export const AIR = 'leap';
const FREE = new Set(['stand', 'step', 'step2']); // her arms swing as she walks; in any other pose they have something to do
const ease = u => u * u * (3 - 2 * u), clamp = u => Math.min(1, Math.max(0, u));

/**
 * Her body moving by keys, for story() and for play() (play.js). One per show: it has her things (props) in the room.
 * moves({ KEYS, PARTS, name }) → frame(t, aspect, thingsNow): t within these keys; thingsNow: what the things
 * are told instead of t ([second, now], play()).
 */
export function performer({ THREE, rig, POSE, props, gaze = 'ahead' }) {
  const Q = rig.compile(POSE), BONES = Object.keys(rig.BONES), q = new THREE.Quaternion(), hips = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const heights = new Map(), height = k => { const key = `${k.pose}:${k.x}:${k.z}:${k.face}:${k.on}`; if (!heights.has(key)) heights.set(key, rig.stand(Q, k.pose, k.pose, 0, k.x, k.z, k.face) + k.on); return heights.get(key); };
  const hand = (side = 'both') => side === 'both' ? hand('left').clone().add(hand('right')).multiplyScalar(.5) : rig.where(rig.BONES[side === 'left' ? 'LeftHandMiddle1' : 'RightHandMiddle1'] ? (side === 'left' ? 'LeftHandMiddle1' : 'RightHandMiddle1') : side === 'left' ? 'LeftHand' : 'RightHand', side === 'left' ? a : b);
  const group = new THREE.Group(), world = rig.stage.parent, off = rig.offset(); group.name = 'Yoga2ShowThings'; /* flow/photo.js leaves them out of the city's photo */ group.position.set(-off.x, 0, -off.z); world?.add(group);
  const inShow = v => v.clone().add({ x: off.x, y: 0, z: off.z }); // positions are given in the show's own metres
  const hands = holder({ THREE, rig }), grip = { palm: side => { const p = hands.palm(side === 'left' ? 'Left' : 'Right'); return p && { at: inShow(p.at), facing: p.facing }; }, clearOfHead: (at, r) => inShow(hands.clearOfHead(at.clone().sub({ x: off.x, y: 0, z: off.z }), r)), both: (at, r, k = 1, cup = false) => hands.both({ at: at.clone().sub({ x: off.x, y: 0, z: off.z }), r, k, cup }) };
  const things = props?.({ THREE, group, grip, hand: side => inShow(hand(side)), where: bone => inShow(rig.where(bone, new THREE.Vector3())) }) || {};
  function moves({ KEYS, PARTS, name = '' }) {
    let walked = 0;

    function pose(t) {
      let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
      const A = KEYS[i], B = KEYS[i + 1] || A, T = Math.max(1e-6, B.t - A.t), lin = clamp((t - A.t) / T), way = Math.hypot(B.x - A.x, B.z - A.z);
      const u = ease(lin), go = B.jump ? lin : u, mix = k => A[k] + (B[k] - A[k]) * go;
      // In the air: through the leap and into the landing.
      const [from, to, v] = B.jump ? (lin < .5 ? [A.pose, AIR, ease(lin * 2)] : [AIR, B.pose, ease(lin * 2 - 1)]) : [A.pose, B.pose, u];
      // On her feet to another place: steps of half a metre, laid over the two poses in the middle of the way.
      // Carried (ride, 1.8): what she sits on moves, not her legs.
      const walking = !B.jump && !B.ride && (way > .25 || Math.abs(B.face - A.face) > 50) ? Math.min(1, Math.sin(Math.PI * lin) * 2.2) : 0;
      walked = walking ? (way > .25 ? go * way / .55 : go * Math.abs(B.face - A.face) / 60) : 0;
      const swings = FREE.has(A.pose) && FREE.has(B.pose), side = Math.sin(walked * Math.PI), s = Math.abs(side) * walking, foot = side >= 0 ? 'step' : 'step2';
      const turn = bone => { q.copy(Q[from][bone]).slerp(Q[to][bone], v); if (s > 1e-3 && /Leg|Arm$/.test(bone) && (swings || !/Arm/.test(bone))) q.slerp(Q[foot][bone], /UpLeg|Leg/.test(bone) ? s : s * .5); return q; };
      const face = A.face + (B.face - A.face) * go, floor = rig.apply(turn, mix('x'), mix('z'), face);
      return { A, B, T, lin, floor, face };
    }
    return (t, aspect, now = null) => {
      let { A, B, T, lin, floor, face } = pose(t), y;
      if (B.jump) { const y0 = height(A), y1 = height(B); ({ floor } = pose(t)); y = Math.max(floor + Math.min(A.on, B.on), y0 + (y1 - y0) * lin + 4.905 * T * T * lin * (1 - lin)); }
      else y = floor + A.on + (B.on - A.on) * ease(lin);
      rig.lift(y); if (!B.jump && gaze === 'ahead') eyesAhead(rig); // gaze 'pose': her head as the pose has it
      things.update?.(...(now || [t]));
      const part = PARTS.reduce((p, n) => (t >= n.from ? n : p), PARTS[0]), c = part.camera; rig.where('Hips', hips); const her = inShow(hips);
      const look = c.look === 'her' ? [her.x, Math.max(.9, her.y + .15), her.z] : c.look ? [...c.look] : null, sway = c.sway == null ? Math.sin(t * .4) * .12 : Math.sin((now?.[0] ?? t) * .07) * c.sway, a0 = KEYS[1].t, push = c.push ? Math.sin(Math.PI * clamp((t - a0) / Math.max(.1, KEYS.at(-2).t - a0))) * c.push : 0, from = aspect < 1 && c.tall || c.at;
      const pos = c.follow ? [her.x + from[0] + sway, Math.max(.4, her.y - .95 + from[1]), her.z + from[2]] : [from[0] + sway, from[1], from[2] - push];
      const fov = aspect < 1 ? Math.min(62, (c.wide || 40) * 1.35) : c.wide || 40;
      // eyes (interface 1.7, 「從教練眼睛看出去」): the app puts the camera before her face; look: a point, or (none given) straight
      // ahead the way she faces. pos stays for an app before 1.7.
      const sight = c.eyes ? { eyes: true, look: Array.isArray(c.look) ? [...c.look] : [her.x + Math.sin(face * Math.PI / 180) * 10, her.y + .6, her.z + Math.cos(face * Math.PI / 180) * 10] } : { look };
      return { camera: { pos, ...sight, fov }, caption: part.caption || '', banner: t < 2.5 ? name : '', venue: { t } };
    };
  }
  return { moves, dispose() { things.dispose?.(); world?.remove(group); disposeTree(group); } };
}
