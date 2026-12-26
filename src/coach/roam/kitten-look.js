// A tap on a kitten (issues 780 and 782: 「貓咪要可以點擊、會近距離看貓」): it is seen close from the
// coach's eyes (「相機的位置是Luna 的眼睛，拍的是貓咪」), and it looks back at her; the next tap, or going
// anywhere else, and the camera is back where it was. In the town she walks up to a far one first (issue 789: 「點太遠的貓咪，
// 要走過去進到一公尺先」); it waits for her. While it looks, the camera follows the source 'kitten' (devices/stage-camera), so the map and the lesson leave it alone.
import * as THREE from 'three';
import { reducedMotion } from '../../devices/display/motion.js?v=0.20.111';
import { lineIsClear } from '../../show-kit/sight.js?v=0.20.111';
import { NEAR, TOO_NEAR } from './play-kittens.js?v=0.20.111';

const GLIDE = .7, REACH = 20;                       // seconds there and back; how near a finger must come, in pixels

// In front of her face, so that nothing of her own head is in the picture; how much of the screen the kitten may fill (issue 802:
// 「要可以看到貓全身」: all of it, ears, paws and tail, on any shape of screen); and no wider a lens than this, in degrees.
const INSIDE = .6, FACE = .16, FILL = .86, WIDEST = 88;

/** places() → [{ cats (show-kit/kitten.js kittens()), blockers: [Object3D], eyes: { x, y, z } (the coach's), key, busy }]: where kittens are to be seen now.
 *  busy: the picture is the coach's (a lesson runs, she walks somewhere): no look begins, and one that was on ends —
 *  unless the place can hold her still (hold(), letGo(): the yoga hall pauses its lesson, issue 1233 「點貓咪沒效」):
 *  then a tap holds it, the look begins, and the lesson goes on when the look ends.
 *  bare: nothing stands between her and the kittens but her mat.
 *  Where she can walk also far(spot) metres, still, walk(spot), face(spot) (play-mode.js kittens). */
export function createKittenLook({ camera, controls, stageCamera, places, height = () => globalThis.innerHeight || 800, onRuntime = () => {} }) {
  let look = null; // { cats, index, key, from, to, start, back }
  let low = 0, last = null; // how far down she is, 0…1
  let going = null; // { cats, index, key }: she is on her way to this one
  let held = null; // the place whose lesson the look holds still
  const v = new THREE.Vector3(), ease = k => k * k * (3 - 2 * k);
  const free = () => places().filter(p => !p.busy);
  function hit(x, y) {
    const high = height(), wide = high * camera.aspect; let best = null;
    for (const place of places().filter(p => p.walk || p.hold || !p.busy)) place.cats.spots().forEach((s, index) => {
      const p = new THREE.Vector3(s.x, s.y + .2 * s.size, s.z), far = p.distanceTo(camera.position), q = p.clone().project(camera); if (q.z > 1 || q.z < -1) return;
      const px = .24 * s.size / far / Math.tan(camera.fov * Math.PI / 360) * high / 2, off = Math.hypot((q.x - x) * wide / 2, (q.y - y) * high / 2);
      if (off > Math.max(REACH, px) || (best && best.off <= off)) return;
      if (!lineIsClear(p, camera.position, place.blockers, { skip: place.cats.group })) return; // behind a house
      best = { place, index, s, off };
    });
    return best;
  }
  // From her eyes to the kitten; it is the lens that comes near, so a far one is as large as one at her feet.
  // The lens that just holds every corner of its box, seen from pos (need: the half-height it takes, as a tangent).
  function fit(pos, target, box) {
    const view = new THREE.Matrix4().lookAt(pos, target, camera.up).setPosition(pos).invert(); let need = 0, nearest = Infinity;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(view); const far = Math.max(.05, -v.z); nearest = Math.min(nearest, far); need = Math.max(need, Math.abs(v.y) / far / FILL, Math.abs(v.x) / far / camera.aspect / FILL); }
    return { need, nearest };
  }
  function shot(place, index) {
    const box = place.cats.box(index), target = box.getCenter(new THREE.Vector3()), eyes = new THREE.Vector3(place.eyes.x, place.eyes.y, place.eyes.z), pos = eyes.clone().add(v.copy(target).sub(eyes).setLength(FACE));
    const { need, nearest } = fit(pos, target, box);
    // In the yoga hall only her own mat lies between them: a dark green strip along the bottom of the screen. It is left out.
    return { pos, target, near: place.bare ? nearest * .9 : camera.near, magnify: Math.tan(camera.fov * Math.PI / 360) / Math.min(need, Math.tan(WIDEST * Math.PI / 360)) };
  }
  const lens = value => { stageCamera.magnify = value; stageCamera.project(); };
  function end() { if (held) { const h = held; held = null; h.letGo?.(); } if (!look) return; look.cats.notice(look.index, null); stageCamera.near = look.from.near; look.giveBack(); look = null; stageCamera.lend(null); lens(1); onRuntime('kitten', { phase: 'left' }); }
  // The camera as it was before the look, at once.
  const giveBack = () => { if (!look) return; stageCamera.copyTarget(look.from.target); stageCamera.copyPosition(look.from.pos); stageCamera.lookAt(controls.target); end(); };
  function begin(place, index, s, now) {
    look = { cats: place.cats, index, s, key: place.key, start: now, back: false, from: { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near }, to: shot(place, index), arrived: false };
    look.giveBack = stageCamera.person.aside(); // round the kitten from its own shot; theirs from before comes back after (end)
    stageCamera.lend(giveBack); place.cats.notice(index, look.to.pos); onRuntime('kitten', { phase: 'look', code: `${place.key}:${index}` });
  }
  const leave = () => { if (going) going.cats.notice(going.index, null); going = null; };
  // On the way: it looks at her coming. She stands still: beside it, the look begins; anywhere else, she was sent elsewhere.
  function arrive(now) {
    const place = places().find(p => p.key === going.key); if (!place) return leave();
    const { cats, index } = going, s = cats.spots()[index]; cats.notice(index, place.eyes);
    if (!place.still) return; if (place.far(s) > NEAR + .3) return leave();
    going = null; begin(place, index, s, now);
  }
  // To this one: she walks there first if it is far (or too near).
  function come({ place, index, s }, now) {
    leave();
    if (place.walk && (place.far(s) > NEAR || place.far(s) < TOO_NEAR)) { if (!place.walk(s)) return false; going = { cats: place.cats, index, key: place.key }; place.cats.notice(index, place.eyes); onRuntime('kitten', { phase: 'walk', code: `${place.key}:${index}` }); }
    else { if (place.busy && place.hold) { place.hold(); held = place; } begin(place, index, s, now); }
    return true;
  }
  const all = () => places().filter(p => p.walk || p.hold || !p.busy).flatMap(place => place.cats.spots().map((s, index) => ({ place, index, s, d: Math.hypot(s.x - place.eyes.x, s.z - place.eyes.z) }))).sort((a, b) => a.d - b.d);
  return {
    /** She crouches before it (issue 795: 「要蹲下看貓咪」; standing, her own arms and chest were in the way): how far down, 0…1,
     *  and the kitten she turns to. */
    get crouch() { return ease(low); },
    get at() { return look?.s || null; },
    /** True while the camera is at a kitten: false at once when the picture is somebody else's again. */
    get on() { return Boolean(look) && free().some(p => p.key === look.key); },
    /** The program moves the camera (the glide to the kitten and back); once there, the person may turn and zoom round it
     *  (the person, 2026-12-19: 「看貓的時候，相機的移動，前面是程式決定，之後人還是可以移動」). */
    get gliding() { return Boolean(look) && (look.back || !look.arrived); },
    /** The camera has come to her eyes: she is not drawn, as nobody sees their own head (阿橘's paw was before the kitten, issue 930). */
    get inside() { return Boolean(look) && camera.position.distanceTo(look.to.pos) < INSIDE && !look.back; },
    /** What a tap there would reach, without tapping (scripts/random-person.mjs looks before it chooses). */
    what(x, y) { const found = look ? null : hit(x, y); return found && { kind: 'kitten', name: `${found.place.key}:${found.index}` }; },
    /** Every kitten there is now, nearest first, and her own pet: { number, kind ('cat' | 'dog'), hers (it goes with her), metres }; number is what go() takes. */
    get list() { return all().map(({ place, s }, i) => ({ number: i + 1, kind: s.kind || 'cat', ...(s.hers ? { hers: true } : {}), metres: +Math.hypot(s.x - place.eyes.x, s.z - place.eyes.z).toFixed(1) })); },
    /** Where each stands, for the words of the picture (flow/screen-words.js). */
    get places() { return all().map(({ s }) => ({ name: s.kind === 'dog' ? '狗' : '貓', at: [s.x, s.y + .2 * s.size, s.z], high: .4 * s.size })); },
    /** To that one, as a tap on it: she walks there if it is far. leave(): away from the one she looks at. */
    go(number, now) { if (look) giveBack(); const found = all()[number - 1]; return Boolean(found) && come(found, now); },
    leave(now) { return Boolean(look) && this.tap(0, 0, now); },
    /** A tap at −1…1 across and up. True: it was for a kitten (or ended looking at one), and for nothing else. */
    tap(x, y, now) {
      if (look) { if (!look.back) { look.back = true; look.start = now; look.cats.notice(look.index, null); look.to = { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near, magnify: camera.zoom }; } return true; }
      const found = hit(x, y); return Boolean(found) && come(found, now);
    },
    /** Each frame, before the camera's own update (which app.js leaves out while `on`: its limits are another place's). */
    update(now) {
      if (going) arrive(now);
      const step = last == null ? 0 : reducedMotion() ? 1 : Math.max(0, now - last) / GLIDE, down = look && !look.back ? 1 : 0; last = now; low += Math.max(-step, Math.min(step, down - low));
      if (!look) return;
      const place = places().find(p => p.key === look.key);
      if (!place) return end(); // another place: it has put the camera where it wants it
      if (place.busy) return giveBack();
      if (!look.back && !look.faced) look.faced = place.face?.(look.s) !== false; // squarely to it, as soon as she may turn (issue 1226)
      if (!look.back) look.to = shot(place, look.index); // her eyes, on their way down
      const k = reducedMotion() ? 1 : ease(Math.min(1, Math.max(0, (now - look.start) / GLIDE))), t = look.back ? 1 - k : k, cam = stageCamera.as('kitten');
      // There: seen from her eyes all the time (the person, 2026-12-19: 「第一人視角看貓咪」; issue 1226: zoomed out, the camera went
      // back over her head and showed her hair before the kitten). The person's turn and tilt turn her look, their zoom is the lens.
      if (!look.back && k >= 1) {
        look.arrived = true; const out = stageCamera.fromEyes({ pos: look.to.pos.toArray(), target: look.to.target.toArray() });
        cam.stand({ ...out, cut: 1 }); cam.near = look.to.near;
        lens(Math.max(look.to.magnify * out.lens, Math.tan(camera.fov * Math.PI / 360) / Math.tan(WIDEST * Math.PI / 360))); return; }
      cam.lerpTarget(look.from.target, look.to.target, t); cam.lerpPosition(look.from.pos, look.to.pos, t); cam.lookAt(controls.target); cam.near = look.from.near + (look.to.near - look.from.near) * t; lens(look.to.magnify ** t);
      if (look.back && k >= 1) end();
    },
    end,
    /** The person asks for the lesson (the bar, 「繼續」): the look ends at once and the camera is back where it was. */
    giveBack,
  };
}
