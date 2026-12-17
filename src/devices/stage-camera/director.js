// Where the camera stands when the person is not moving it (the person, 2026-12-12, issue 206:
// 「除非人指令控制（語音/手指），相機位置要程式幫忙決定」). Pure numbers, no three.js:
// play-mode.js glides the camera to these shots, play-levels.js keeps a show's coach big enough.
//
// - street: on the map, high behind her looking up the avenue (the view the person chose:
//   「只要有地面」); she walks to a level and the camera follows.
// - close: she performs (dance, jump, turn; a level's own view): in front of her, her whole body
//   about 3/4 of the screen's height, so there is a show to watch (「舞蹈表演，相機鏡頭要夠近」).
// - The bird's-eye view of the town only when asked (「俯瞰街景」, or the person's pinch).
// Offsets are from her feet: pos is the camera, target the point it looks at.

// The street view looks at her (issue 305): when the person touches the screen the camera is theirs
// as it is, and turning or pinching goes around her, with no move by the program.
// Her eyes (m above her feet, standing): what the camera aims at (issue 713: 「相機對準眼睛，zoom in 眼對眼才是對的」).
// Measured on the coach's GLB; EYES_OVER_HEAD is how far above her Head bone they are, for a show's moving head.
export const EYE_Y = 1.5, EYES_OVER_HEAD = .085;
export const STREET = Object.freeze({ pos: Object.freeze([0, 27 + EYE_Y, 15]), target: Object.freeze([0, EYE_Y, 0]) });
// Her height (m) and how much of the screen's height she fills in the close shot.
export const BODY = 1.75, CLOSE_FILL = .75;
// A show's coach: standing, at least half the screen's height (NDC span of 2 is all of it).
// Taller than SHOW_MAX_SPAN on the screen is the show's own close-up (the face in the yoga show),
// kept as it is; below it her head and feet stay on the screen.
export const SHOW_MIN_SPAN = 2 * .5, SHOW_MAX_SPAN = 2 * .85, SHOW_MIN_DISTANCE = 2.2;

// How near a shot has come to her, 0 (the program's own distance, or far away) to 1 (eye to eye): at half the
// program's distance for a shot near her; for a far one (the street) between
// 4.5 m and 2.2 m, coming down right by her: earlier, the camera went through the house across the street.
export function nearness(distance, own) {
  const far = Math.min(4.5, own), near = Math.min(2.2, own / 2);
  const k = Math.max(0, Math.min(1, (far - distance) / Math.max(1e-6, far - near))); return k * k * (3 - 2 * k);
}

// A shot moved for the zoom (相機遠近, issue 222, and the person's pinch): zoom times as far. Coming near, the point it
// looks at moves to her eyes (eyeY) and the camera comes down level with them: up close it is eye to eye (issue 713),
// not her belly seen from above. eyeY: their
// height, or where they are ([x, y, z], a show's moving head); null: only the distance. A show's shot may look past her (a
// serve, the far side of the net): coming near goes to her all the way from three quarters of the distance on, or she left the picture.
export function zoomShot(pos, target, zoom = 1, eyeY = null) {
  if (!(zoom > 0) || zoom === 1) return { pos: [...pos], target: [...target] };
  const o = pos.map((v, i) => v - target[i]), own = Math.hypot(...o) || 1e-6, r = own * zoom, k = eyeY == null ? 0 : nearness(r, own);
  const eyes = Array.isArray(eyeY) ? eyeY : [target[0], eyeY, target[2]], to = Array.isArray(eyeY) ? Math.max(k, Math.min(1, (1 - zoom) / .25)) : k, look = target.map((v, i) => (to ? v + (eyes[i] - v) * to : v)), up = Math.asin(Math.max(-1, Math.min(1, o[1] / own))) * (1 - k), side = Math.atan2(o[0], o[2]);
  return { pos: [look[0] + r * Math.cos(up) * Math.sin(side), look[1] + r * Math.sin(up), look[2] + r * Math.cos(up) * Math.cos(side)], target: look };
}

// The close shot for her heading (0 faces the first camera, +z), the camera's vertical field (deg)
// and the person's zoom.
// The town's lens. The yoga room uses a longer one (devices/display/scene.js ORBIT.fov, issue 457).
export const PLAY_FOV = 35;
// How far it draws, in metres: a closed room, or a place with a sky (the town, a level's venue: the beach's sky is a ball of 300 m).
export const REACH = Object.freeze({ room: 40, open: 400 });

export function closeShot(heading = 0, fov = 35, zoom = 1) {
  const half = Math.tan((fov * Math.PI) / 360), d = (BODY / 2 / CLOSE_FILL) / half;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const shot = zoomShot([fx * d, 1.3, fz * d], [0, BODY * .52, 0], zoom, EYE_Y);
  return { ...shot, distance: d * zoom };
}

// The taxi ride (issue 864): behind the car and above its roof, looking along the road; yaw: the way it looks (0 = south).
export function rideShot(yaw = 0, zoom = 1) {
  const x = Math.sin(yaw), z = Math.cos(yaw); return zoomShot([-x * 9.5, 6, -z * 9.5], [x * 1.5, 1.1, z * 1.5], zoom);
}

// Three side by side, she in the middle (the Cosplay 館): as near as the picture's width allows, aimed low, so on an
// upright phone they stand in the upper half, over the choices.
export function rowShot(fov = 35, aspect = 1, half = 1.3) {
  const t = Math.tan((fov * Math.PI) / 360), d = Math.max(1.45 / t, half / (t * Math.min(aspect, 2)));
  return { pos: [0, 1.5, d], target: [0, 1.25 - .07 * d, 0], distance: d };
}

// Where to try the close shot, in turn, when something stands between the camera and her (a house
// across the street): straight in front, then a little to either side, her side, her back.
export const CLOSE_TURNS = Object.freeze([0, .6, -.6, 1.2, -1.2, Math.PI / 2, -Math.PI / 2, Math.PI]);

// Which shot a list of coach steps asks for: a walk (or going to a door) follows her from the
// street view; dancing, jumping and turning in place get the close view; camera steps are the
// person's own (null: leave the camera where they put it).
export function shotForSteps(steps = []) {
  if (steps.some(s => s.name === 'camera')) return null;
  if (steps.some(s => s.name === 'take_taxi' || s.name === 'walk' || s.name === 'back_to_mat')) return 'street';
  if (steps.some(s => ['dance', 'jump', 'turn', 'face'].includes(s.name))) return 'close';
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
// The person's zoom moves that limit with it (2x: twice as far), so the show keeps their distance.
export function showDistance(distance, fov = 35, zoom = 1) {
  if (!(distance > 0) || !(fov > 0)) return null;
  const far = (zoom > 0 ? zoom : 1) * Math.max(SHOW_MIN_DISTANCE, BODY / ((SHOW_MIN_SPAN / 2) * 2 * Math.tan((fov * Math.PI) / 360)));
  return distance > far + 1e-3 ? far : null;
}
