// The camera where somebody asked for it, in words or numbers, and there it stays on her wherever she goes (issue 2477; ChengYeh, 2026-12-26: an AI that
// works the app has the camera too, in a lesson, a show and the town alike, with a close-up level with her eyes). Pure numbers, no three.js.
//   turn      degrees round her from her front (0), to her left (90), her back (180), her right (-90); it goes round with her, a moment after her
//   up        degrees above her eyes (0: level with them)
//   distance  metres from her eyes, through the lens it was asked with: a show that changes its lens shows her as large
// It stands in the place of the program's own shot, so everything laid over a shot holds for it too: walls, the ground, the person's fingers.
const RAD = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), half = fov => Math.tan(fov * RAD / 2);
export const COMES_MS = 600, WHOLE = 2.1, FAR = 14; // ms on its way; m of the picture's height for all of her; farther than this she is a dot, and a side of her comes nearer
const FOLLOWS = .5; // s after her as she turns: a spin does not swing the camera about
/** The picture's height for her face, m: an upright phone's is narrow, and her whole head is to be in it. */
export const faceHigh = aspect => Math.max(.5, .32 / aspect);
/** How far away a picture so many metres high is, at that lens. */
export const farFor = (high, fov) => high / 2 / half(fov);
/** How far under her eyes the middle of the picture is: her face near, her middle when all of her is in it. */
export const drop = high => Math.min(.68, Math.max(.03, high / 2 - .33));

/** heading(): the way she faces, radians, 0 to +z. from: { az, el, r } where the camera is now (round her eyes). goal: { turn, up, distance }, degrees and metres. */
export function createHeldShot({ heading, from, goal, fov, now = () => performance.now(), still = false }) {
  let to = { ...goal }, start = { ...from }, began = now(), faces = heading(), last = began, lens = fov;
  const follow = () => { const at = now(), dt = Math.max(0, at - last) / 1000; last = at; faces += wrap(heading() - faces) * (still ? 1 : 1 - Math.exp(-dt / FOLLOWS)); return at; };
  /** Where it stands now: { az, el, r } (r through the lens it was asked with). */
  const place = () => {
    const at = follow(), t = still ? 1 : Math.min(1, (at - began) / COMES_MS), k = t * t * (3 - 2 * t);
    return { az: start.az + wrap(faces + to.turn * RAD - start.az) * k, el: start.el + (to.up * RAD - start.el) * k, r: start.r * (to.distance / start.r) ** k };
  };
  return {
    get goal() { return { ...to }; },
    /** Something of it otherwise; on its way from where it is. */
    change(more, fovNow = lens) { start = place(); began = now(); to = { ...to, ...more }; lens = fovNow; },
    /** The shot for her eyes and the lens that is on: { pos, target }. */
    shot(eyes, fovNow) {
      const { az, el, r: far } = place(), r = far * half(lens) / half(fovNow), high = 2 * far * half(lens);
      return { pos: [eyes[0] + r * Math.cos(el) * Math.sin(az), eyes[1] + r * Math.sin(el), eyes[2] + r * Math.cos(el) * Math.cos(az)], target: [eyes[0], eyes[1] - drop(high), eyes[2]] };
    },
  };
}
