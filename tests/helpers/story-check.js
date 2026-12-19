// What can be told of a show written with show-kit/story.js without drawing it: told in words a person understands
// (scripts/building.mjs prints them; tests/buildings.test.js asks that there are none).
import * as THREE from 'three';
import { createShowRig, captureRest } from '../../src/coach/show/show-rig.js';
import { loadCharacter } from './character.js';

const ASPECT = 428 / 800; // an upright phone
export async function checkStory(show) {
  const { keys, parts, poses } = show.story, out = [], say = text => { if (!out.includes(text)) out.push(text); };
  if (keys[0]?.t !== 0) say(`the first key must be at 0 seconds, it is at ${keys[0]?.t}`); if (keys.at(-1).t !== show.seconds) say(`the last key must be at ${show.seconds} seconds, it is at ${keys.at(-1).t}`);
  if (parts[0]?.from !== 0) say('the first part must be from 0');
  keys.forEach((k, i) => {
    if (!poses[k.pose]) say(`${k.t} s: no pose called 「${k.pose}」; there are ${Object.keys(poses).join(', ')}`);
    const p = keys[i - 1]; if (!p) return; const T = k.t - p.t, way = Math.hypot(k.x - p.x, k.z - p.z), up = k.on - p.on;
    if (!(T > 0)) return say(`${k.t} s: this key comes after the one at ${p.t} s but is not later`);
    // Carried (ride): as fast as a thing she rides goes (a jet ski, 20 m/s), up and down without jumping.
    if (k.ride && way / T > 20) say(`${p.t}–${k.t} s: she is carried ${way.toFixed(1)} m in ${T.toFixed(1)} s, faster than anything she rides: give her ${(way / 12).toFixed(1)} s`);
    if (!k.jump && !k.ride && way / T > 2.2) say(`${p.t}–${k.t} s: she goes ${way.toFixed(1)} m in ${T.toFixed(1)} s, faster than she can walk: give her ${(way / 1.4).toFixed(1)} s`);
    if (!k.jump && !k.ride && Math.abs(up) > .3) say(`${p.t}–${k.t} s: she goes ${up > 0 ? 'up' : 'down'} ${Math.abs(up).toFixed(1)} m without jumping: jump: true`);
    if (Math.abs(k.face - p.face) / T > 260) say(`${p.t}–${k.t} s: she turns ${Math.round(Math.abs(k.face - p.face))} degrees in ${T.toFixed(1)} s: give her ${(Math.abs(k.face - p.face) / 180).toFixed(1)} s`);
    if (k.jump) {
      if (T < .3 || T > 1) say(`${p.t}–${k.t} s: a jump takes 0.4 to 0.9 s, this one ${T.toFixed(1)} s`);
      if (way > .5) { const dir = Math.atan2(k.x - p.x, k.z - p.z) * 180 / Math.PI, off = Math.abs(((k.face - dir) % 360 + 540) % 360 - 180); if (off > 70) say(`${k.t} s: she jumps ${Math.round(off)} degrees away from where she faces; people jump forwards: turn her first`); }
      if (p.pose === 'stand') say(`${p.t} s: she jumps from standing straight: a 'crouch' key before it`);
    }
  });
  for (const [i, p] of parts.entries()) { if (!p.caption) say(`part ${i + 1} (${p.from} s): no caption`); if ([...(p.caption || '')].length > 16) say(`part ${i + 1}: the caption 「${p.caption}」 is too long for a phone: 16 characters at most`); if (i && !(p.from > parts[i - 1].from)) say(`part ${i + 1}: its from must be later than the one before`); if (!p.camera?.at || !p.camera?.look) say(`part ${i + 1}: its camera needs at and look`); }
  const said = parts.filter(p => p.say); said.forEach((p, i) => { const room = (said[i + 1]?.from ?? show.seconds) - p.from, need = [...p.say].length * .24 + .4; if (need > room) say(`${p.from} s: 「${p.say}」 takes about ${need.toFixed(1)} s to say and there are ${room.toFixed(1)} s`); });
  if (out.length) return out;

  // Played on her real bones, five times a second (ten took the unit tests over their 5 seconds on a busy computer).
  const STEP = .2;
  const model = await loadCharacter(), world = new THREE.Group(), stage = new THREE.Group(); stage.add(model); world.add(stage); const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  let player; try { player = await show.build({ THREE, rig }); } catch (error) { return [`the show does not build: ${error.message}`]; }
  const cam = new THREE.PerspectiveCamera(40, ASPECT, .05, 100), v = new THREE.Vector3(), lost = new Map(), small = new Map(), behind = new Map();
  try {
    for (let s = 0; s < show.seconds; s += STEP) {
      const f = player.frame(s, ASPECT); if (!f.camera.pos.every(Number.isFinite) || !f.camera.look.every(Number.isFinite)) { say(`${s.toFixed(1)} s: the camera has no place (NaN)`); break; }
      cam.fov = f.camera.fov; cam.position.set(...f.camera.pos); cam.lookAt(...f.camera.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); world.updateMatrixWorld(true);
      const part = parts.reduce((p, n) => (s >= n.from ? n : p), parts[0]);
      if (part.camera?.eyes) continue; // from her own eyes (1.7): the app puts the camera before her face, she is not in the picture
      const head = rig.where('Head', v).clone().add({ x: 0, y: .1, z: 0 }), n = head.clone().project(cam), feet = rig.where('LeftFoot', new THREE.Vector3()).project(cam);
      // Looking at something with her (the person, 2026-12-19: 「看貓、看城市、看.....都是第一人視角」): the camera aims at a thing
      // and stands behind her, the way she faces — that is what she looks at, so it is seen from her eyes (eyes: true).
      if (Array.isArray(part.camera?.look)) { const l = rig.where('LeftArm', new THREE.Vector3()), r = rig.where('RightArm', new THREE.Vector3()), face = l.sub(r).cross(new THREE.Vector3(0, 1, 0)).setY(0).normalize(), ahead = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        if (face.dot(ahead) > Math.cos(60 * Math.PI / 180)) behind.set(part, (behind.get(part) || 0) + STEP); }
      if (Math.abs(n.x) > .95 || n.y > .95 || n.y < -.6 || n.z > 1) lost.set(part, (lost.get(part) || 0) + STEP);                         // below -.6 the panel covers her
      else if (head.distanceTo(cam.position) < .7) say(`${s.toFixed(1)} s: the camera is ${head.distanceTo(cam.position).toFixed(1)} m from her face`);
      else if (Math.abs(n.y - feet.y) < .35 && head.distanceTo(cam.position) > 7) small.set(part, (small.get(part) || 0) + STEP);
    }
  } catch (error) { say(`the show stops with an error: ${error.message}`); }
  for (const [p, s] of lost) if (s > .6) say(`「${p.caption}」 (from ${p.from} s): her face is out of an upright phone's picture for ${s.toFixed(1)} s: look: 'her', or move the camera`);
  for (const [p, s] of behind) if (s > .6) say(`「${p.caption}」 (from ${p.from} s): she looks at it and the camera looks with her from behind for ${s.toFixed(1)} s: what she looks at is seen from her eyes (camera eyes: true)`);
  for (const [p, s] of small) if (s > 1) say(`「${p.caption}」 (from ${p.from} s): she is small on the screen: bring the camera nearer`);
  const before = world.children.length; player.dispose(); rig.end(); if (before > 1 && world.children.length !== 1) say('things are left in the room after the show: add them to group');
  return out;
}
