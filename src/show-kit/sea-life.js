// The animals of the 海洋生物館 (the person, 2026-12-17: 「有企鵝、有水母、有海獅、...」), out of round shapes (shapes.js). Each gives { group,
// update(second, …) }; its movement is worked out from the second alone. Metres; the nose towards +z; y = 0 is the ground it stands on,
// for those that swim the middle of the body.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, ball, body, mesh } from './shapes.js?v=0.19.137';

const INK = 0x14181c, WHITE = 0xf6f4ee, eyes = (x, y, z, r) => [-1, 1].flatMap(s => [part(ball(r, 10, 8), INK, [s * x, y, z]), part(ball(r * .34, 8, 6), 0xffffff, [s * x + r * .3, y + r * .4, z + r * .8])]);

/** An emperor penguin, 0.78 m tall. update(second, { walk: 0…1, flap: 0…1, slide: on its belly }) */
export function penguin({ size = 1, seed = 0 } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(), feet = []; group.name = 'Yoga2Penguin'; group.scale.setScalar(size); group.add(body);
  const coat = (x, y, z) => (z > .035 + .25 * Math.abs(x) && y < .56 ? (y > .47 ? 0xfbe3a0 : WHITE) : 0x23303d);
  body.add(mesh([part(ball(.17, 24, 18), coat, [0, .33, 0], { scale: [1, 1.72, .92] }), part(ball(.1, 20, 14), (x, y, z) => (Math.abs(x) > .055 && z > -.02 && y < .68 && y > .585 ? 0xf6b63c : 0x1c2630), [0, .66, .012], { scale: [1, .98, 1.02] }),
    part(new THREE.ConeGeometry(.022, .1, 8), (x, y) => (y < .655 ? 0xe9833a : 0x1c2630), [0, .655, .135], { turn: [Math.PI / 2 + .12, 0, 0] }), part(new THREE.ConeGeometry(.06, .12, 8), 0x23303d, [0, .1, -.15], { turn: [-2.3, 0, 0], scale: [1, 1, .5] }), ...eyes(.052, .685, .078, .0125)]));
  const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * .15, .5, 0); w.add(mesh([part(ball(.09, 12, 10), (x, y, z) => (s * x < .012 ? WHITE : 0x23303d), [s * .02, -.13, 0], { scale: [.26, 1.65, .62] })])); body.add(w); return [w, s]; });
  for (const s of [-1, 1]) { const f = new THREE.Group(); f.position.set(s * .075, .02, .04); f.add(mesh([0, -.35, .35].map(a => part(ball(.028, 8, 6), 0xe9833a, [Math.sin(a) * .04, 0, Math.cos(a) * .04], { scale: [.8, .45, 1.7], turn: [0, a, 0] })))); group.add(f); feet.push([f, s]); }
  return { group, update(second, { walk = 0, flap = 0, slide = false } = {}) {
    const t = second + seed * 1.7, step = Math.sin(t * 8.5) * walk;
    body.rotation.set(slide ? 1.42 : .03 * Math.sin(t * 1.1), slide ? 0 : .22 * Math.sin(t * .6) * (1 - walk), slide ? 0 : step * .17); body.position.set(0, slide ? .13 : Math.abs(step) * .02, slide ? -.3 : 0);
    for (const [w, s] of wings) w.rotation.z = s * (slide ? .9 : .12 + .06 * Math.sin(t * 1.9 + s) + walk * .35 + flap * (.75 + .55 * Math.sin(t * 16)));
    for (const [f, s] of feet) { f.visible = !slide; f.position.y = .02 + Math.max(0, s * step) * .045; f.position.z = .04 + s * Math.cos(t * 8.5) * .05 * walk; }
  } };
}

/** A sea lion sitting up, 1.25 m tall, its ball on its nose. update(second, { ball: 0…1 how high it throws it, clap: 0…1 }) */
export function seaLion({ size = 1 } = {}) {
  const group = new THREE.Group(), front = new THREE.Group(), head = new THREE.Group(); group.name = 'Yoga2SeaLion'; group.scale.setScalar(size); group.add(front); front.position.set(0, .2, .05);
  const fur = (x, y, z) => (z > .1 + Math.abs(x) * .6 && y > .1 ? 0xa9805c : 0x6d4c36);
  group.add(mesh([part(ball(.27, 24, 18), 0x6d4c36, [0, .25, -.38], { scale: [1.02, .84, 1.9] }), part(ball(.14, 16, 12), 0x5d402d, [0, .12, -.95], { scale: [.9, .6, 1.5] }), ...[-1, 1].map(s => part(ball(.12, 14, 10), 0x4b3324, [s * .13, .05, -1.18], { scale: [.75, .22, 1.7], turn: [0, -s * .5, 0] }))]));
  front.add(mesh([part(body([[0, -.06, -.5, .2, .18], [0, .04, -.26, .275, .25], [0, .2, -.06, .27, .26], [0, .42, .06, .215, .215], [0, .62, .11, .165, .17], [0, .78, .14, .13, .13]], 34, 30), fur)])); head.position.set(0, .76, .15); front.add(head);
  head.add(mesh([part(ball(.145, 22, 16), 0x7a563d, [0, 0, 0], { scale: [1, .95, 1.08] }), part(ball(.08, 16, 12), 0xb08862, [0, -.03, .135], { scale: [1.12, .78, 1.05] }), part(ball(.03, 10, 8), INK, [0, .0, .215], { scale: [1.25, .8, .8] }), ...eyes(.075, .045, .105, .02),
    ...[-1, 1].flatMap(s => [part(ball(.026, 8, 6), 0x5d402d, [s * .135, .04, -.03], { scale: [.6, .7, 1.5] }), ...[-.16, 0, .16].map(a => part(new THREE.CylinderGeometry(.0022, .001, .17, 4), WHITE, [s * .135, -.045 + a * .12, .16], { turn: [0, 0, s * (Math.PI / 2 - a)] }))])]));
  const arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .2, .18, .06); a.add(mesh([part(ball(.13, 14, 10), 0x4f3626, [s * .1, -.14, .03], { scale: [.42, 1.62, .8], turn: [0, 0, s * .5] }), part(ball(.1, 12, 8), 0x4b3324, [s * .22, -.33, .1], { scale: [1.1, .25, 1.5] })])); front.add(a); return [a, s]; });
  const toy = new THREE.Mesh(new THREE.SphereGeometry(.17, 28, 20), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 })), p = toy.geometry.attributes.position, tint = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.setHex([0xe84a4a, 0xfaf7ee, 0x2f86d6, 0xfaf7ee, 0xf4c136, 0xfaf7ee][Math.floor(((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI / 2 + 1) % 1) * 5.999)]).toArray(tint, i * 3);
  toy.geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3)); toy.castShadow = true; group.add(toy); const nose = new THREE.Vector3(), inv = new THREE.Matrix4();
  return { group, ball: toy, update(second, { ball: up = 0, clap = 0 } = {}) {
    const t = second; front.rotation.set(.05 * Math.sin(t * 1.7), .1 * Math.sin(t * .9), .05 * Math.sin(t * 1.3)); head.rotation.set(-1.02 + .06 * Math.sin(t * 2.3), 0, .08 * Math.sin(t * 1.9));
    for (const [a, s] of arms) a.rotation.set(-clap * .9, 0, s * (clap * (.35 + .55 * Math.abs(Math.sin(t * 9)))));
    group.updateMatrixWorld(true); nose.set(0, 0, .235 + .165).applyMatrix4(head.matrixWorld).applyMatrix4(inv.copy(group.matrixWorld).invert()); toy.position.copy(nose); toy.position.y += up; toy.rotation.set(t * .8, t * 1.9, 0);
  } };
}

// What swims: transparent things have their own materials, one for each colour.
const glow = new Map(), soft = (color, opacity) => { const key = `${color}:${opacity}`; if (!glow.has(key)) glow.set(key, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); return glow.get(key); };
const bell = new THREE.SphereGeometry(.2, 26, 12, 0, Math.PI * 2, 0, Math.PI * .56), heart = new THREE.SphereGeometry(.1, 16, 10).scale(1, .55, 1).translate(0, .06, 0);
const threads = mergeGeometries(Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r = .15; return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, .2, .42, .66].map((d, k) => new THREE.Vector3(Math.cos(a + k * .25) * r * (1 - k * .16), -d, Math.sin(a + k * .25) * r * (1 - k * .16)))), 10, .0032, 4); }));
const frills = mergeGeometries(Array.from({ length: 4 }, (_, i) => { const a = i * Math.PI / 2 + .4, g = new THREE.PlaneGeometry(.07, .5, 1, 14), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, .03 * Math.sin(y * 30 + i)); p.setX(k, p.getX(k) * (.5 + (y + .25) * 1.4)); } return g.translate(0, -.22, .045).rotateY(a); }));
/** A jellyfish, its bell 0.4 m wide; it beats and sinks. color: its light. */
export function jellyfish({ color = 0xff8fd8, size = 1, seed = 0 } = {}) {
  const group = new THREE.Group(), cap = new THREE.Mesh(bell, soft(color, .42)), core = new THREE.Mesh(heart, soft(color, .8)), tail = new THREE.Group(); group.name = 'Yoga2Jellyfish'; group.scale.setScalar(size);
  tail.add(new THREE.Mesh(threads, soft(color, .5)), new THREE.Mesh(frills, soft(color, .34))); group.add(cap, core, tail); const home = { x: 0, y: 0, z: 0 };
  return { group, at(x, y, z) { Object.assign(home, { x, y, z }); return this; }, update(second) {
    const t = second * 1.15 + seed * 2.1, beat = Math.pow(.5 + .5 * Math.sin(t * 2), 2); cap.scale.set(1 - .16 * beat, 1 + .2 * beat, 1 - .16 * beat); core.scale.setScalar(1 - .1 * beat); tail.scale.set(1 - .2 * beat, 1 + .1 * beat, 1 - .2 * beat); tail.rotation.set(.12 * Math.sin(t * .9), t * .12, .12 * Math.cos(t * .7));
    group.position.set(home.x + .09 * Math.sin(t * .37), home.y + .26 * Math.sin(t * .31) + .05 * beat, home.z + .07 * Math.cos(t * .43)); group.rotation.z = .12 * Math.sin(t * .5);
  } };
}
/** A whale shark, 4.4 m long, white spots on its blue back. */
export function whaleShark({ size = 1 } = {}) {
  const group = new THREE.Group(), tail = new THREE.Group(), BACK = 0x39607c, BELLY = 0xd9e6ea; group.name = 'Yoga2WhaleShark'; group.scale.setScalar(size);
  const skin = (x, y, z) => { const row = Math.round(z / .17), ox = (row % 2) * .09; if (y < -.17 - .05 * Math.sin(z * 2)) return BELLY; if (y < .02 && z > .75 && z < 1.2 && Math.abs(((z - .75) / .09) % 1 - .5) < .16) return 0x22404f; return Math.abs(z / .17 - row) < .26 && Math.abs(((x + ox) / .18) - Math.round((x + ox) / .18)) < .24 && y > -.1 ? 0xe9f3f5 : BACK; };
  group.add(mesh([part(body([[0, .02, -1.95, .1, .12], [0, .03, -1.5, .2, .25], [0, .04, -.8, .38, .4], [0, .02, 0, .53, .47], [0, 0, .8, .58, .44], [0, 0, 1.4, .59, .34], [0, .01, 1.74, .53, .24], [0, .01, 1.86, .36, .12], [0, .01, 1.88, .02, .02]], 90, 56), skin), part(new THREE.ConeGeometry(.22, .62, 4).rotateY(Math.PI / 4), BACK, [0, .62, -.35], { scale: [.2, 1, 1.15], turn: [-.45, 0, 0] }),
    ...[-1, 1].map(s => part(ball(.36, 14, 10), (x, y) => (y < -.2 ? BELLY : BACK), [s * .82, -.2, .62], { scale: [1.6, .1, .62], turn: [0, s * .5, -s * .28] })), part(new THREE.TorusGeometry(.47, .02, 6, 30, Math.PI), INK, [0, -.02, 1.8], { turn: [-Math.PI / 2 + .12, 0, 0], scale: [1, .3, 1] }), ...eyes(.585, .03, 1.42, .042)]));
  tail.position.set(0, .02, -1.85); tail.add(mesh([part(ball(.2, 14, 10), skin, [0, 0, -.12], { scale: [.6, .8, 1.8] }), part(new THREE.ConeGeometry(.24, 1.05, 4), BACK, [0, .46, -.5], { turn: [-.6, 0, 0], scale: [.16, 1, 1] }), part(new THREE.ConeGeometry(.18, .7, 4), BACK, [0, -.3, -.42], { turn: [Math.PI + .6, 0, 0], scale: [.16, 1, 1] })])); group.add(tail);
  return { group, update(second) { tail.rotation.y = .38 * Math.sin(second * 1.5); group.rotation.z = .05 * Math.sin(second * .7); } };
}
/** A ray, its wings 1.7 m from tip to tip. */
export function ray({ size = 1 } = {}) {
  const group = new THREE.Group(), top = (x, y) => (y > -.005 ? (Math.hypot(Math.abs(x) - .22, 0) < .05 ? 0xe7eef0 : 0x2d4052) : 0xe9eef0); group.name = 'Yoga2Ray'; group.scale.setScalar(size);
  group.add(mesh([part(ball(.26, 20, 12), top, [0, 0, 0], { scale: [.95, .34, 1.45] }), part(new THREE.CylinderGeometry(.012, .003, 1.1, 5), 0x2d4052, [0, 0, -.85], { turn: [Math.PI / 2, 0, 0] }), ...[-1, 1].map(s => part(ball(.05, 8, 6), 0x2d4052, [s * .13, 0, .4], { scale: [.5, .5, 1.6] })), ...eyes(.22, .03, .2, .018)]));
  const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.x = s * .14; w.add(mesh([part(new THREE.ConeGeometry(.42, .78, 22, 6), top, [s * .34, 0, -.02], { turn: [0, 0, -s * Math.PI / 2], scale: [.13, 1, 1] })])); group.add(w); return [w, s]; });
  return { group, update(second) { const f = Math.sin(second * 1.9); for (const [w, s] of wings) w.rotation.z = s * .42 * f; group.position.y -= .03 * f; } };
}
/** A sea turtle, 0.9 m long. */
export function turtle({ size = 1 } = {}) {
  const group = new THREE.Group(); group.name = 'Yoga2Turtle'; group.scale.setScalar(size); const skin = (x, y, z) => (Math.sin(x * 60) * Math.sin(z * 60) > .35 ? 0x5d7a4a : 0xa9b884);
  group.add(mesh([part(ball(.3, 26, 16), (x, y, z) => (y < -.01 ? 0xe6d9a8 : Math.abs(Math.sin(z * 14 + Math.abs(x) * 4)) < .16 || Math.abs(Math.sin(x * 13)) < .14 ? 0x8a6a3a : 0x55682f), [0, 0, 0], { scale: [1, .42, 1.24] }), part(ball(.1, 16, 12), skin, [0, .03, .46], { scale: [.85, .8, 1.15] }), ...eyes(.07, .06, .52, .016)]));
  const limbs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const a = new THREE.Group(); a.position.set(s * .2, -.02, f > 0 ? .24 : -.28); a.add(mesh([part(ball(.12, 12, 8), skin, [s * (f > 0 ? .24 : .12), 0, f > 0 ? -.05 : -.06], { scale: f > 0 ? [2.1, .16, .72] : [1.1, .16, .8], turn: [0, s * (f > 0 ? .5 : -.6), 0] })])); group.add(a); return [a, s, f]; });
  return { group, update(second) { for (const [a, s, f] of limbs) { const k = Math.sin(second * 2.1 + (f > 0 ? 0 : 1.6)); a.rotation.set(0, s * .25 * Math.cos(second * 2.1) * f, s * (f > 0 ? .55 : .2) * k); } } };
}
/** Many fish that swim round together: one draw call. way(i, second) → { x, y, z, heading }. colors: two, its body and its band. */
export function school(count, { size = 1, colors = [0xff8a2c, 0xfbf7ee], way }) {
  const shape = (geometry, list) => { const m = mesh(list); return m.geometry; }, band = (x, y, z) => (Math.abs(z - .035) < .016 || Math.abs(z + .055) < .013 ? colors[1] : colors[0]);
  const g = shape(null, [part(ball(.1, 16, 12), band, [0, 0, 0], { scale: [.36, .72, 1.25] }), part(new THREE.ConeGeometry(.07, .1, 4).rotateY(Math.PI / 4), colors[0], [0, 0, -.16], { turn: [Math.PI / 2, 0, 0], scale: [.18, 1.05, 1] }), part(new THREE.ConeGeometry(.04, .08, 4), colors[0], [0, .075, -.01], { scale: [.2, 1, 1.4], turn: [-.4, 0, 0] }), ...eyes(.031, .018, .085, .011)]);
  const fish = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), count), o = new THREE.Object3D(); fish.name = 'Yoga2Fish'; fish.frustumCulled = false; o.scale.setScalar(size); o.rotation.order = 'YXZ';
  return { group: fish, update(second) { for (let i = 0; i < count; i++) { const p = way(i, second); o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.heading + .22 * Math.sin(second * 9 + i * 1.3), 0); o.updateMatrix(); fish.setMatrixAt(i, o.matrix); } fish.instanceMatrix.needsUpdate = true; } };
}
