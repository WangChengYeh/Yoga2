// A tap on a kitten (issues 780 and 782: 「貓咪要可以點擊、會近距離看貓」): the camera comes close to it and it looks at the
// person; the next tap, or going anywhere else, and the camera is back where it was. While it looks, the camera follows
// the source 'kitten' (devices/stage-camera), so the map and the lesson leave it alone.
import * as THREE from 'three';

const GLIDE = .7, REACH = 20;                       // seconds there and back; how near a finger must come, in pixels
const TURNS = [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI];

// The coach must not stand in the picture: how far from her middle the line from the camera to the kitten keeps, in metres.
const CLEAR_OF_HER = .55;
const past = (a, b, p) => { const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * k - p.x, a.z + dz * k - p.z); };

/** places() → [{ cats (show-kit/kitten.js kittens()), blockers: [Object3D], her: { x, z }, key, busy }]: where kittens are to be seen now.
 *  busy: the picture is the coach's (a lesson runs, she walks somewhere): no look begins, and one that was on ends. */
export function createKittenLook({ camera, controls, stageCamera, places, height = () => globalThis.innerHeight || 800, onRuntime = () => {} }) {
  let look = null; // { cats, index, key, from, to, start, back }
  const v = new THREE.Vector3(), ray = new THREE.Raycaster(), ease = k => k * k * (3 - 2 * k);
  const clear = (a, b, blockers, skip) => { const d = a.distanceTo(b); ray.set(a, v.copy(b).sub(a).normalize()); ray.near = .02; ray.far = d; return !ray.intersectObjects(blockers, true).some(h => { for (let o = h.object; o; o = o.parent) { if (o === skip) return false; if (!o.visible) return false; } return true; }); };
  const free = () => places().filter(p => !p.busy);
  function hit(x, y) {
    const high = height(), wide = high * camera.aspect; let best = null;
    for (const place of free()) place.cats.spots().forEach((s, index) => {
      const p = new THREE.Vector3(s.x, s.y + .2 * s.size, s.z), far = p.distanceTo(camera.position), q = p.clone().project(camera); if (q.z > 1 || q.z < -1) return;
      const px = .24 * s.size / far / Math.tan(camera.fov * Math.PI / 360) * high / 2, off = Math.hypot((q.x - x) * wide / 2, (q.y - y) * high / 2);
      if (off > Math.max(REACH, px) || (best && best.off <= off)) return;
      if (!clear(p, camera.position, place.blockers, place.cats.group)) return; // behind a house
      best = { place, index, s, off };
    });
    return best;
  }
  function shot({ place, s }) {
    const target = new THREE.Vector3(s.x, s.y + .21 * s.size, s.z), far = Math.max(.42, .3 / Math.min(1, camera.aspect * 1.1)) * s.size / .5 / (2 * Math.tan(camera.fov * Math.PI / 360));
    const az = s.doing === 'sleep' ? s.turn : Math.atan2(camera.position.x - s.x, camera.position.z - s.z), up = .26, at = a => new THREE.Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)).multiplyScalar(far).add(target);
    const open = t => !place.her || past(at(az + t), target, place.her) >= Math.min(CLEAR_OF_HER, Math.hypot(target.x - place.her.x, target.z - place.her.z) - .05);
    const turn = TURNS.find(t => open(t) && clear(target, at(az + t), place.blockers, place.cats.group)) ?? 0;
    return { pos: at(az + turn), target };
  }
  function end() { if (!look) return; look.cats.notice(look.index, null); look = null; onRuntime('kitten', { phase: 'left' }); }
  return {
    /** True while the camera is at a kitten: false at once when the picture is somebody else's again. */
    get on() { return Boolean(look) && free().some(p => p.key === look.key); },
    /** A tap at −1…1 across and up. True: it was for a kitten (or ended looking at one), and for nothing else. */
    tap(x, y, now) {
      if (look) { if (!look.back) { look.back = true; look.start = now; look.cats.notice(look.index, null); look.to = { pos: camera.position.clone(), target: controls.target.clone() }; } return true; }
      const found = hit(x, y); if (!found) return false;
      look = { cats: found.place.cats, index: found.index, key: found.place.key, start: now, back: false,
        from: { pos: camera.position.clone(), target: controls.target.clone() }, to: shot(found) };
      look.cats.notice(look.index, look.to.pos); onRuntime('kitten', { phase: 'look', code: `${look.key}:${look.index}` }); return true;
    },
    /** Each frame, before the camera's own update (which app.js leaves out while `on`: its limits are another place's). */
    update(now) {
      if (!look) return;
      const place = places().find(p => p.key === look.key);
      if (!place) return end(); // another place: it has put the camera where it wants it
      if (place.busy) { stageCamera.copyTarget(look.from.target); stageCamera.copyPosition(look.from.pos); stageCamera.lookAt(controls.target); return end(); }
      const k = ease(Math.min(1, Math.max(0, (now - look.start) / GLIDE))), t = look.back ? 1 - k : k, cam = stageCamera.as('kitten');
      cam.lerpTarget(look.from.target, look.to.target, t); cam.lerpPosition(look.from.pos, look.to.pos, t); cam.lookAt(controls.target);
      if (look.back && k >= 1) end();
    },
    end,
  };
}
