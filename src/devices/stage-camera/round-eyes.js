// 繞著眼睛：the one rule of how the person moves the camera, everywhere (issue 907, the person, 2026-12-17: 「一直都是人眼爲中心
// 移動相機水平垂直，zoom in out」「不該有例外」). Pure numbers, no three.js.
//
// Every place (the town, a lesson, a show, the taxi) only says its own shot: where the camera stands and what it looks at.
// What the person changed is laid over it here and nowhere else:
//   left / right, up / down   the camera goes round her eyes, as far from them as it was
//   nearer / farther          the camera goes along the line to her eyes; nearer, it looks at them more and more and comes
//                             level with them (issue 713: 「相機對準眼睛，zoom in 眼對眼才是對的」)
// What the place's shot looks at (her middle, so that all of her is in the picture; the town's middle, from high over it) gives way to her on the way in (beside, below).
// Nothing changed by the person: the place's shot exactly as it is. Nothing here remembers anything, so the picture under the
// fingers and the picture after they lift are the same one (issue 902).
import { nearness, EYE_Y, STREET, PLAY_FOV } from './director.js?v=0.21.40';

export const FLOOR = .12, HIGHEST = 89, BODY = .3, STEP = 2; // only what the world has (the person, 2026-12-19: 「物理世界沒有的限制通通拿掉」): the camera is not under the ground (m over it), nor inside her (BODY: her body's radius, as play-car.js; below her eyes); 89°: straight above has no up
const RAD = Math.PI / 180, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const angle = v => Math.asin(clamp(v, -1, 1));

/** A shot as seen from her eyes: az, el, r: where the camera is round them; aim: what it
 *  looks at, as deep in the picture as they are (or the point the place names itself: shot.aim). */
export function seen({ pos, target, aim = null }, eyes) {
  const o = pos.map((v, i) => v - eyes[i]), r = Math.hypot(...o) || 1e-6, f = target.map((v, i) => v - pos[i]), far = Math.hypot(...f) || 1e-6;
  const deep = -o.reduce((sum, v, i) => sum + v * f[i] / far, 0);
  return { az: Math.atan2(o[0], o[2]), el: angle(o[1] / r), r, aim: aim ? [...aim] : deep > .05 * r ? f.map((v, i) => pos[i] + v / far * deep) : [...target] };
}
const stand = ({ az, el, r, aim }, eyes) => ({ pos: [eyes[0] + r * Math.cos(el) * Math.sin(az), eyes[1] + r * Math.sin(el), eyes[2] + r * Math.cos(el) * Math.cos(az)], target: [...aim] });

// How high the camera is seen from her eyes: the shot's own angle own, coming level with them as it comes near (k, 0-1), and the
// person's up on it. What of theirs only takes the shot's angle back shrinks with it: 「近一點」 twice in the town, 51° taken off a shot
// from 76° above, stood on the ground looking up at her. angleOf(own, k, angleBack(own, k, el)) is el.
const angleOf = (own, k, up) => { const back = own * up < 0 ? Math.sign(up) * Math.min(Math.abs(up), Math.abs(own)) : 0; return (own + back) * (1 - k) + up - back; };
const angleBack = (own, k, el) => { const s = Math.sign(own) || 1, level = Math.abs(own) * (1 - k), e = el * s; return s * (e >= level ? e - level : e >= 0 ? e / (1 - k) - Math.abs(own) : e - Math.abs(own)); };
// How much of what a shot looks at beside her is still looked at, 1 (as far as the shot stands) to 0 (at her alone): all of it goes by the time the
// camera is as near as the street's view, or at half the shot's distance. From high over the town the shot looks at the town's middle; kept in
// proportion on the way in, that had her off the side of an upright phone's picture (issue 3005: 「相機focus 完全偏掉」).
function beside(distance, own) {
  const near = Math.min(Math.hypot(STREET.pos[1] - EYE_Y, STREET.pos[2]), own / 2);
  return Math.max(0, Math.min(1, Math.log(Math.max(1e-6, distance) / near) / Math.log(own / near)));
}

/**
 * The place's shot with the person's change on it: { pos, target, r: how far from her eyes, upDeg: what of the change up or
 * down is to be seen }. fov: the lens (degrees, up and down). ground(x, z): how high the ground is under a camera there (m; the
 * town has its hill and mountains, issue 1155): it comes down to FLOOR over it and no lower, the same everywhere. A place's own
 * shot may be lower and is left so.
 */
// over: what she overlooks, far under her (the town under the tower). Pulled out, the camera rises as it goes: its own angle goes
// over to the one from that place up through her eyes, all of it far out (1 − the shot's distance / the camera's), so that from
// far it looks down over her at the whole of it (the person, 2026-12-20: 「這個塔的目的就是要可以鳥看整個城市」); near, as the shot.
export function roundEyes(shot, eyes, { turnDeg = 0, upDeg = 0, zoom = 1 } = {}, { fov = PLAY_FOV, ground = () => 0, over = null } = {}) {
  const s = seen(shot, eyes);
  const r = s.r * zoom, lens = Math.tan(fov * RAD / 2) / Math.tan(PLAY_FOV * RAD / 2), k = zoom < 1 ? nearness(r * lens, s.r * lens) : 0, keep = zoom < 1 ? zoom * Math.min(1 - k, beside(r * lens, s.r * lens)) : 1;
  const down = over && zoom > 1 ? Math.atan2(eyes[1] - over[1], Math.hypot(eyes[0] - over[0], eyes[2] - over[2])) : null;
  const own = down != null && down > s.el ? s.el + (down - s.el) * (1 - 1 / zoom) : s.el, az = s.az + turnDeg * RAD, wanted = angleOf(own, k, upDeg * RAD);
  // As low as the ground lets it: under the camera and all the way from it to her eyes, nothing of the ground between (issue 1331:
  // 「鏡頭在山坡上，控制不好」: under the camera was low, the slope between stood before her). Found again from there (three steps reach it on a slope).
  // The ground looked at every STEP metres of the way, however far (issue 1400: zoomed out to the tower, 16 looks were 9 m apart and
  // missed the hill's ridges: the camera saw through the slope).
  const n = Math.max(16, Math.ceil(r / STEP)), along = Array.from({ length: n }, (_, i) => (i + 1) / n);
  let low = angle((FLOOR - eyes[1]) / r);
  for (let i = 0; i < 4; i++) {
    const e = Math.max(wanted, low), dx = r * Math.cos(e) * Math.sin(az), dz = r * Math.cos(e) * Math.cos(az);
    low = Math.max(low, ...along.map(f => angle((ground(eyes[0] + dx * f, eyes[2] + dz * f) + FLOOR - eyes[1]) / (r * f)))); // only ever higher: it settles
  }
  low = Math.max(low, -Math.acos(Math.min(1, BODY / r))); // not inside her
  // The ground holds for every shot, the person's change or not (issue 1331: the taxi's own shot from behind, on the hill road, had the
  // slope before her, and a shot below the ground was let be). Nothing to change and nothing in the way: the shot as it is.
  if (!turnDeg && !upDeg && zoom === 1 && s.el >= low - 1e-9) return { pos: [...shot.pos], target: [...shot.target], r: s.r, upDeg: 0 };
  const el = clamp(wanted, low, Math.max(low, HIGHEST * RAD));
  return { ...stand({ az, el, r, aim: s.aim.map((v, i) => eyes[i] + (v - eyes[i]) * keep) }, eyes), r, upDeg: angleBack(own, k, el) / RAD };
}
/** The change that puts the camera at az, el, r round her eyes, over this shot (a command: 「側面」「俯瞰街景」). */
export function changeTo(shot, eyes, { az, el, r }, { fov = PLAY_FOV } = {}) {
  const s = seen(shot, eyes), zoom = r / s.r, lens = Math.tan(fov * RAD / 2) / Math.tan(PLAY_FOV * RAD / 2), k = zoom < 1 ? nearness(r * lens, s.r * lens) : 0;
  return { turnDeg: wrap(az - s.az) / RAD, upDeg: angleBack(s.el, k, el) / RAD, zoom };
}

/**
 * Seen from her own eyes (a kitten looked at, the person 2026-12-19: 「第一人視角看貓咪」, issue 1226): the camera stays where the
 * shot puts it; the person's turn and tilt turn her look round it, as far as lookUp (radians) up or down; their zoom is not a
 * distance here but the lens (laid on by the caller). → { pos, target, upDeg: what of the tilt is to be seen }.
 */
export function fromEyes(shot, { turnDeg = 0, upDeg = 0 } = {}, { lookUp = 1.2 } = {}) {
  const aim = shot.target.map((v, i) => v - shot.pos[i]), far = Math.hypot(...aim) || 1, own = Math.asin(Math.max(-1, Math.min(1, aim[1] / far)));
  const az = Math.atan2(aim[0], aim[2]) + turnDeg * RAD, el = Math.max(-lookUp, Math.min(lookUp, own - upDeg * RAD));
  return { pos: [...shot.pos], target: [shot.pos[0] + far * Math.cos(el) * Math.sin(az), shot.pos[1] + far * Math.sin(el), shot.pos[2] + far * Math.cos(el) * Math.cos(az)], upDeg: (own - el) / RAD };
}
