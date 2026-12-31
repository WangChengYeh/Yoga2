// Where the camera stands when the person is not moving it (the person, 2026-12-12, issue 206:
// 「除非人指令控制（語音/手指），相機位置要程式幫忙決定」). Pure numbers, no three.js:
// play-mode.js glides the camera to these shots, play-levels.js keeps a show's coach big enough.
//
// - street: on the map, high behind her looking up the avenue (the view the person chose:
//   「只要有地面」); she walks to a level and the camera follows.
// - close: she performs (dance, jump, turn; a level's own view): in front of her, her whole body
//   about 3/4 of the screen's height, so there is a show to watch (「舞蹈表演，相機鏡頭要夠近」).
// - dance: as close, but far enough for her hands: out to the sides, over her head (docs/DANCE.md).
// - The bird's-eye view of the town only when asked (「俯瞰街景」, or the person's pinch).
// Offsets are from her feet: pos is the camera, target the point it looks at.

// The street view looks at her (issue 305): when the person touches the screen the camera is theirs
// as it is, and turning or pinching goes around her, with no move by the program.
// Her eyes (m above her feet, standing): what the camera aims at (issue 713: 「相機對準眼睛，zoom in 眼對眼才是對的」).
// Measured on the coach's GLB; EYES_OVER_HEAD is how far above her Head bone they are, for a show's moving head.
export const EYE_Y = 1.5, EYES_OVER_HEAD = .085, CROWN_OVER_HEAD = .22; // (and the top of her head)
export const STREET = Object.freeze({ pos: Object.freeze([0, 27 + EYE_Y, 15]), target: Object.freeze([0, EYE_Y, 0]) });
/** The street view behind her as she faced when she came onto the map (heading: 0 is +z; π, the north, is STREET itself). Out of a
 *  door she faces along its street, so drawn out the long town fits an upright phone (issue 1282). */
export const streetShot = (heading = Math.PI) => { const [, y, d] = STREET.pos, s = Math.sin(heading), c = Math.cos(heading); return { pos: [-d * s, y, -d * c].map(v => Math.abs(v) < 1e-9 ? 0 : v), target: [...STREET.target] }; };
// Her height (m) and how much of the screen's height she fills in the close shot.
export const BODY = 1.75, CLOSE_FILL = .75;
// A show's coach: standing, at least half the screen's height (NDC span of 2 is all of it).
// Taller than SHOW_MAX_SPAN on the screen is the show's own close-up (the face in the yoga show),
// kept as it is; below it her head and feet stay on the screen.
export const SHOW_MIN_SPAN = 2 * .5, SHOW_MAX_SPAN = 2 * .95, SHOW_MIN_DISTANCE = 2.2;

// How near a shot has come to her, 0 (the program's own distance, or far away) to 1 (eye to eye): at half the
// program's distance for a shot near her; for a far one (the street) between
// 4.5 m and 2.2 m, coming down right by her: earlier, the camera went through the house across the street.
export function nearness(distance, own) {
  const far = Math.min(4.5, own), near = Math.min(2.2, own / 2);
  const k = Math.max(0, Math.min(1, (far - distance) / Math.max(1e-6, far - near))); return k * k * (3 - 2 * k);
}
// How much of what a shot looks at beside her is still looked at, 1 (as far as the shot stands) to 0 (at her alone): all of it goes by the time the
// camera is as near as the street's view, or at half the shot's distance. From high over the town the shot looks at the town's middle; kept in
// proportion on the way in, that had her off the side of an upright phone's picture (issue 3005: 「相機focus 完全偏掉」).
export function beside(distance, own) {
  const near = Math.min(Math.hypot(STREET.pos[1] - EYE_Y, STREET.pos[2]), own / 2);
  return Math.max(0, Math.min(1, Math.log(Math.max(1e-6, distance) / near) / Math.log(own / near)));
}

// The close shot for her heading (0 faces the first camera, +z) and the camera's vertical field (deg).
// The town's lens. The yoga room uses a longer one (devices/display/scene.js ORBIT.fov, issue 457).
export const PLAY_FOV = 35;
// How far it draws, in metres: a closed room, or a place with a sky (the town, a level's venue: the beach's sky is a ball of 300 m).
// room, open: how far the camera draws (a room, the open town). nearest, venue, town: how near and how far the person may take it,
// the same everywhere, and only what the world has (the person, 2026-12-19: 「物理世界沒有的限制通通拿掉」): nearest where the camera
// would touch her face (m from her eyes), farthest the end of what is drawn (a venue 40 m, the open town 400 m). Walls stop it before that (stageCamera.walls).
// The open town draws past that by the town's breadth with its hills (issue 1285: with the mat in its middle, the far half lies beyond her).
export const REACH = Object.freeze({ room: 40, open: 520, nearest: .3, venue: 40, town: 400 });

export function closeShot(heading = 0, fov = 35) {
  const half = Math.tan((fov * Math.PI) / 360), d = (BODY / 2 / CLOSE_FILL) / half;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  return { pos: [fx * d, 1.3, fz * d], target: [0, BODY * .52, 0], distance: d };
}

// A dance: from her feet to her hands over her head, and her arms out to the sides, as near as the picture's shape allows. On an upright phone
// the close shot is ±.54 m wide and cut both arms off. Never farther than half the screen's height for her, as in a show (SHOW_MIN_SPAN).
export const DANCE_WIDE = .95, DANCE_TALL = 1.28;
export function danceShot(heading = 0, fov = 35, aspect = 1) {
  const t = Math.tan((fov * Math.PI) / 360), d = Math.min(Math.max(DANCE_TALL, DANCE_WIDE / aspect), BODY / SHOW_MIN_SPAN) / t;
  return { pos: [Math.sin(heading) * d, 1.3, Math.cos(heading) * d], target: [0, DANCE_TALL - .12, 0], distance: d };
}

// Where she stands in the close shot, of the screen's height from its top: the top of her hair, and the soles of her feet.
// high: another height for the top, her hands at the top of her leap at a level's end (LEAP: measured, Luna 2.27 m, 阿中 2.36, 阿橘 2.06; issue 2259).
export const LEAP = 2.4;
export function closeSpan(high = BODY * 1.01) {
  const { pos: [, y, d], target } = closeShot(0, PLAY_FOV), dip = Math.atan2(y - target[1], d), half = Math.tan(PLAY_FOV * Math.PI / 360);
  const at = h => .5 - Math.tan(Math.atan2(h - y, d) + dip) / half / 2;
  return { head: at(high), feet: at(-BODY * .02) };
}

// The taxi ride (issue 864): behind the car and above its roof, looking along the road; yaw: the way it looks (0 = south).
export function rideShot(yaw = 0) {
  const x = Math.sin(yaw), z = Math.cos(yaw); return { pos: [-x * 9.5, 6, -z * 9.5], target: [x * 1.5, 1.1, z * 1.5] };
}

// Three side by side, she in the middle (the Cosplay 館): as near as the picture's width allows, aimed low, so on an
// upright phone they stand in the upper half, over the choices. On its side the choices are beside her: aimed so that her feet stand on
// the bar and the room's name on its wall is whole.
export function rowShot(fov = 35, aspect = 1, half = 1.3) {
  const t = Math.tan((fov * Math.PI) / 360), wide = aspect > 1, d = Math.max((wide ? 1.5 : 1.45) / t, half / (t * Math.min(aspect, 2)));
  return { pos: [0, 1.5, d], target: [0, wide ? 1.5 - .09 * d : 1.25 - .07 * d, 0], distance: d };
}

// Where she stands in rowShot, as closeSpan: the top of her hair, and her soles.
export function rowSpan(aspect) {
  const { pos: [, y, d], target } = rowShot(PLAY_FOV, aspect), dip = Math.atan2(y - target[1], d), at = h => .5 - Math.tan(Math.atan2(h - y, d) + dip) / Math.tan(PLAY_FOV * Math.PI / 360) / 2;
  return { head: at(BODY * 1.01), feet: at(-BODY * .02) };
}

// Where the top of a room's name on its wall (src/venues/cosplay.js, company.js, pets.js: 3.01 m up, 2.4 m behind her) stands in rowShot, of the
// screen's height from its top: lower on a tall narrow phone, where the camera is farther back.
export const ROOM_NAME = Object.freeze({ y: 3.01, z: -2.4 });
export function nameSpan(aspect) {
  const { pos: [, y, d], target } = rowShot(PLAY_FOV, aspect), dip = Math.atan2(y - target[1], d);
  return .5 - Math.tan(Math.atan2(ROOM_NAME.y - y, d - ROOM_NAME.z) + dip) / Math.tan(PLAY_FOV * Math.PI / 360) / 2;
}

// Where to try the close shot, in turn, when something stands between the camera and her (a house
// across the street): straight in front, then a little to either side, her side, her back.
export const CLOSE_TURNS = Object.freeze([0, .6, -.6, 1.2, -1.2, Math.PI / 2, -Math.PI / 2, Math.PI]);

// Which shot a list of coach steps asks for: a walk (or going to a door) follows her from the
// street view; jumping and turning in place get the close view, dancing its own; camera steps are the
// person's own (null: leave the camera where they put it).
export function shotForSteps(steps = []) {
  if (steps.some(s => s.name === 'camera')) return null;
  if (steps.some(s => s.name === 'take_taxi' || s.name === 'walk' || s.name === 'back_to_mat')) return 'street';
  if (steps.some(s => s.name === 'dance')) return 'dance';
  if (steps.some(s => ['jump', 'turn', 'face'].includes(s.name))) return 'close';
  return 'keep';
}

// Is the camera still on its shot? Both offsets within tol metres.
export function onShot(now, want, tol = .25) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return far(now.pos, want.pos) <= tol && far(now.target, want.target) <= tol;
}

// A show's frame: the camera's distance to her (m) and its vertical field (deg). The farthest the
// camera may be for her full height (BODY, standing) to fill SHOW_MIN_SPAN of the screen, or null
// when it is that close already. By distance, not by how tall she looks: crouched, lying or in the
// air she looks short and the camera would chase her.
// How far a show's aim is moved to the middle of her, 0…1, so that she is on the screen: no more than needed, or the picture
// jumps the moment it begins. fits(k): aims there and says whether she is.
export function leastShift(fits) {
  if (fits(0)) return 0; if (!fits(1)) return 1;
  let no = 0, yes = 1; for (let i = 0; i < 7; i++) { const k = (no + yes) / 2; if (fits(k)) yes = k; else no = k; }
  fits(yes); return yes;
}
export function showDistance(distance, fov = 35) {
  if (!(distance > 0) || !(fov > 0)) return null;
  const far = Math.max(SHOW_MIN_DISTANCE, BODY / ((SHOW_MIN_SPAN / 2) * 2 * Math.tan((fov * Math.PI) / 360)));
  return distance > far + 1e-3 ? far : null;
}
