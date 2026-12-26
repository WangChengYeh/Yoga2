// A kitten out of round shapes: no picture and no model to fetch, so it is there at once on any phone (the person,
// 2026-12-16: 「放幾隻小貓在房內、街道」). kitten({ look, doing, size }) → { group, update(second) }. Metres, its paws at y = 0, its
// face towards +z. doing: 'sit' (tail and head move, it blinks), 'sleep' (curled up, breathing), 'walk' (legs go; who
// puts it along a path is kittens()). Each moving part is one mesh with its colours in the points: 5 draw calls at most.
import * as THREE from 'three';
import { part, ball, limb, mesh } from './shapes.js?v=0.20.110';

export const LOOKS = Object.freeze({
  orange: { fur: 0xe0954a, dark: 0xb9672a, light: 0xf9ead2, eye: 0x7fa03c },
  grey: { fur: 0x9a9b9f, dark: 0x66686e, light: 0xf0eeea, eye: 0xd9a62e },
  cream: { fur: 0xf3e3c8, dark: 0xcfa878, light: 0xfffaf0, eye: 0x5b93b8 },
  black: { fur: 0x3a3840, dark: 0x2b2930, light: 0xf2efe9, eye: 0xe2b93b },
});
const PINK = 0xe79a94, INK = 0x1c1715;

function head(k, asleep, dog) {
  const g = new THREE.Group(), stripes = (x, y, z) => (y > .045 && z < .075 && Math.abs(Math.sin(x * 95)) > .8) ? k.dark : (z > .045 && y < -.012 ? k.light : k.fur);
  // A dog (issue 1220, a pet from its photo): a snout with a black nose, ears that hang; a cat: a small muzzle and pointed ears.
  const list = dog ? [part(ball(.1, 22, 16), (x, y, z) => (z > .05 && y < -.01 ? k.light : k.fur), [0, 0, 0], { scale: [1.04, .96, .98] }), part(ball(.05, 16, 12), k.light, [0, -.032, .09], { scale: [.95, .75, 1.25] }), part(ball(.016), INK, [0, -.01, .148], { scale: [1.3, .9, .8] })]
    : [part(ball(.1, 22, 16), stripes, [0, 0, 0], { scale: [1.08, .94, .95] }), part(ball(.036), k.light, [0, -.03, .082], { scale: [1.35, .8, .8] }), part(ball(.011), PINK, [0, -.012, .112], { scale: [1.2, .8, .7] })];
  if (dog) for (const s of [-1, 1]) list.push(part(ball(.05, 12, 10), k.dark, [s * .098, .005, -.01], { turn: [0, 0, s * .28], scale: [.42, 1.25, .85] }));
  else for (const s of [-1, 1]) list.push(part(new THREE.ConeGeometry(.043, .085, 10), k.fur, [s * .062, .1, -.008], { turn: [0, 0, -s * .3], scale: [1, 1, .55] }), part(new THREE.ConeGeometry(.026, .058, 10), PINK, [s * .062, .096, .012], { turn: [0, 0, -s * .3], scale: [1, 1, .35] }));
  g.add(mesh(list));
  const eyes = new THREE.Group(); eyes.position.set(0, .012, .078);
  const open = new THREE.Group(); eyes.add(open); // one asleep opens them when it is looked at
  if (asleep) { open.visible = false; eyes.add(mesh([-1, 1].map(s => part(new THREE.TorusGeometry(.016, .0032, 5, 10, Math.PI), INK, [s * .043, -.004, .012], { turn: [0, 0, Math.PI] })))); }
  open.add(mesh([-1, 1].flatMap(s => [part(ball(.0225), k.eye, [s * .043, 0, 0], { scale: [1, 1.1, .6] }), part(ball(.0145), INK, [s * .042, 0, .009], { scale: [.8, 1.15, .5] }), part(ball(.0045, 8, 6), 0xffffff, [s * .042 + .006, .008, .0165])])));
  g.add(eyes); return { group: g, eyes, open };
}
// The tail bends from its root: three pieces, each turned a little more than the one before.
function tail(k) {
  const root = new THREE.Group(), joints = []; let on = root;
  for (let i = 0; i < 3; i++) { const j = new THREE.Group(); if (i) j.position.y = .085; j.add(mesh([part(limb(.019 - i * .002, .075), i === 2 || i === 1 ? (x, y) => (y > .05 ? k.dark : k.fur) : k.fur, [0, .042, 0])])); on.add(j); joints.push(j); on = j; }
  return { root, joints };
}
const striped = k => (x, y, z) => (y > .16 && Math.sin(z * 62) > .55 ? k.dark : y < .125 ? k.light : k.fur);

/** One kitten. */
// look: one of LOOKS, or its own colours { fur, dark, light, eye } (a pet from its photo, issue 1220); kind: 'cat' or 'dog'.
export function kitten({ look = 'orange', doing = 'sit', size = 1, seed = 0, kind = 'cat' } = {}) {
  const dog = kind === 'dog', k = typeof look === 'object' && look ? { ...LOOKS.orange, ...(dog ? { eye: 0x4a2f1c } : {}), ...look } : LOOKS[look] || LOOKS.orange, group = new THREE.Group(), legs = []; group.name = 'Yoga2Kitten'; group.scale.setScalar(size);
  const h = head(k, doing === 'sleep', dog), t = tail(k), body = new THREE.Group(); group.add(body, t.root);
  if (doing === 'walk') {
    body.add(mesh([part(ball(.1, 18, 12), striped(k), [0, .185, 0], { scale: [.88, .86, 1.7] })]));
    for (const [x, z] of [[-.05, .11], [.05, .11], [-.05, -.11], [.05, -.11]]) { const l = new THREE.Group(); l.position.set(x, .15, z); l.add(mesh([part(limb(.026, .1), (_, y) => (y < -.1 ? k.light : k.fur), [0, -.074, 0]), part(ball(.03, 10, 8), k.light, [0, -.128, .012], { scale: [.9, .7, 1.2] })])); body.add(l); legs.push(l); }
    h.group.position.set(0, .3, .18); t.root.position.set(0, .21, -.155); t.root.rotation.x = -.5;
  } else if (doing === 'sleep') {
    body.add(mesh([part(ball(.13, 22, 14), (x, y) => (y > .05 && Math.sin(x * 52 + 1) > .6 ? k.dark : k.fur), [-.035, .075, -.015], { turn: [0, .25, 0], scale: [1.25, .66, .88] }), part(ball(.075, 14, 10), k.fur, [-.115, .058, .055], { scale: [1.15, .85, 1.1] }), part(ball(.03), k.light, [-.02, .02, .12], { scale: [1.9, .7, .8] }), part(ball(.03), k.light, [.03, .02, .17], { turn: [0, .5, 0], scale: [1.7, .7, .8] }),
      part(ball(.036), k.fur, [-.045, .034, .088], { scale: [1.5, .9, 1.1] }), part(ball(.036), k.fur, [.018, .03, .125], { turn: [0, -.35, 0], scale: [1, .82, 1.75] })])); // the forelegs: without them the paws lay before it by themselves
    h.group.position.set(.105, .088, .1); h.group.rotation.set(.22, .3, -.2); t.root.position.set(-.19, .042, .03); t.root.rotation.set(Math.PI / 2, 0, -.45); t.joints[1].rotation.z = t.joints[2].rotation.z = -.55;
  } else {
    const coat = (x, y, z) => (z > .045 && Math.abs(x) < .05 && y < .24 ? k.light : z < .02 && Math.sin(y * 70) > .6 ? k.dark : k.fur);
    const list = [part(ball(.1, 20, 14), coat, [0, .145, -.01], { turn: [-.22, 0, 0], scale: [.92, 1.42, .92] })];
    for (const s of [-1, 1]) list.push(part(ball(.06), k.fur, [s * .07, .058, -.02], { scale: [.8, .95, 1.25] }), part(ball(.03, 10, 8), k.light, [s * .085, .02, .06], { scale: [.9, .65, 1.4] }), part(limb(.024, .12), (_, y) => (y < .05 ? k.light : k.fur), [s * .034, .085, .078]), part(ball(.028, 10, 8), k.light, [s * .034, .018, .092], { scale: [.95, .65, 1.2] }));
    body.add(mesh(list)); h.group.position.set(0, .33, .035); t.root.position.set(.05, .03, -.09); t.root.rotation.set(-1.15, 0, -.5);
  }
  h.group.name = 'head'; group.add(h.group); const rest = h.group.rotation.clone(), tailRest = t.root.rotation.z; let seen = 0, last = null;
  return {
    group, doing, kind: dog ? 'dog' : 'cat',
    head: h.group,
    /** walking: how fast its legs go (0: it stands). noticed: somebody looks at it: it looks back, its
     *  head toward them ([round, up] in radians, as seen from its body). */
    update(time, { walking = 1, noticed = false, toward = [0, 0] } = {}) {
      const s = time + seed * 3.7, dt = last == null ? 0 : Math.min(.1, Math.max(0, time - last)); last = time; seen += ((noticed ? 1 : 0) - seen) * Math.min(1, dt * 5);
      if (doing === 'sleep') { const b = 1 + .025 * Math.sin(s * 1.7); body.scale.set(1, b, 1); h.group.position.y = .088 * b + .05 * seen; h.group.rotation.order = 'YXZ'; h.group.rotation.set(rest.x * (1 - seen) - toward[1] * seen, rest.y * (1 - seen) + toward[0] * seen, rest.z + (.12 * Math.sin(s * 1.1) - rest.z) * seen); t.joints[2].rotation.z = -.55 + .35 * seen * Math.sin(s * 3);
        const awake = seen > .35; h.open.visible = awake; h.eyes.children[1].visible = !awake; h.eyes.scale.y = awake && (s % 3.1) < .13 ? .12 : 1; return; }
      const wag = dog ? 7 + 5 * seen : 1.3; // a dog wags, and more when it is looked at
      t.joints[0].rotation.z = .16 * Math.sin(s * wag); t.joints[1].rotation.z = .3 * Math.sin(s * wag - .7); t.joints[2].rotation.z = .42 * Math.sin(s * wag - 1.4); t.root.rotation.z = tailRest;
      h.eyes.scale.y = (s % 4.3) < .13 ? .12 : 1;
      const about = Math.sin(s * .47) * Math.sin(s * .21 + 1); h.group.rotation.set(rest.x + .1 * Math.sin(s * .33) * (1 - seen) - toward[1] * seen, rest.y + (doing === 'sit' ? .75 : .3) * about * (1 - seen), rest.z + .1 * about * (1 - seen) + .16 * seen * Math.sin(s * 1.4));
      legs.forEach((l, i) => { l.rotation.x = walking * .55 * Math.sin(s * 9 + (i === 0 || i === 3 ? 0 : Math.PI)); });
      if (legs.length) body.position.y = walking * .006 * Math.sin(s * 18);
    },
  };
}

/** Where a kitten walking up and down [[x, z], [x, z], …] is at this second: it rests `rest` seconds at each end. */
export function along(path, speed, time, rest = 3) {
  const there = [...path, ...path.slice(1, -1).reverse(), path[0]], legs = [];
  for (let i = 1; i < there.length; i++) { const [a, b] = [there[i - 1], there[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), end = i === path.length - 1 || i === there.length - 1; legs.push({ a, b, walk: long / speed, rest: end ? rest : 0 }); }
  let s = time % legs.reduce((n, l) => n + l.walk + l.rest, 0);
  for (const l of legs) { if (s <= l.walk + l.rest) { const k = Math.min(1, s / l.walk); return { x: l.a[0] + (l.b[0] - l.a[0]) * k, z: l.a[1] + (l.b[1] - l.a[1]) * k, heading: Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]), walking: k < 1 }; } s -= l.walk + l.rest; }
  return { x: path[0][0], z: path[0][1], heading: 0, walking: false };
}

/** Several in one place: each { look, doing, size, at: [x, y, z], turn (degrees) } or { path: [[x, z]…], speed }. */
export function kittens(list) {
  const group = new THREE.Group(); group.name = 'Yoga2Kittens';
  const all = list.map((d, i) => { const k = kitten({ ...d, doing: d.path ? 'walk' : d.doing, seed: i }); if (d.at) { k.group.position.set(...d.at); k.group.rotation.y = (d.turn || 0) * Math.PI / 180; } group.add(k.group); return { ...d, k, pace: 1, late: 0, eye: null, home: k.group.rotation.y }; });
  let before = null, seen = null; // seen: { from, to }: a picture nothing should walk into (clear())
  // Somebody looks at one of them: another that walks waits before it comes between (the orange one filled the picture of the cream one).
  const between = (a, p) => Math.min(...[...all.filter(o => o !== a && o.eye).map(o => [o.eye, o.k.group.position]), ...(seen ? [[seen.from, seen.to]] : [])].map(([eye, c]) => {
    const dx = c.x - eye.x, dz = c.z - eye.z, k = Math.max(0, Math.min(1, ((p.x - eye.x) * dx + (p.z - eye.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p.x - eye.x - dx * k, p.z - eye.z - dz * k) / (.2 + .45 * (a.size || 1));
  }), Infinity);
  return {
    group, get count() { return all.length; },
    /** She is down on the mat, her head toward +x: one that has a place for that (down) is there, or its face looks out from beside hers (issue 2147). */
    floor(on) { for (const a of all) if (a.down) a.k.group.position.set(...(on ? a.down : a.at)); },
    /** Where each one is now, in the world: { x, y, z, turn, size, doing }. */
    spots() { group.updateWorldMatrix(true, true); return all.map(a => { const e = a.k.group.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14], turn: Math.atan2(e[8], e[10]), head: a.k.head.getWorldPosition(new THREE.Vector3()).toArray(), size: a.size || 1, doing: a.k.doing }; }); },
    /** All of it, ears to tail: a box in the world, as it stands now. */
    box(index) { group.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(all[index].k.group, true); },
    /** Somebody looks at it from there (a point in the world), or no longer (null): it stops and turns to them. */
    notice(index, eye) { all[index].eye = eye ? { x: eye.x, y: eye.y ?? 0, z: eye.z } : null; },
    /** She dances to the camera: { from: where it is, to: where she is }, or null. A cat on its way waits before it comes between; one that is there goes on, quicker. */
    clear(picture) { seen = picture; },
    update(time) {
      const dt = before == null ? 0 : Math.min(.1, Math.max(0, time - before)); before = time;
      for (const a of all) {
        if (a.path) { const at = a.k.group.position, waits = !a.eye && dt > 0 && between(a, at) >= 1 && between(a, along(a.path, a.speed || .45, time - a.late)) < 1;
          if (seen && !a.eye && between(a, at) < 1) a.late -= 1.5 * dt;
          if (a.eye || waits) a.late += dt; /* it stops, and goes on from there */ const p = along(a.path, a.speed || .45, time - a.late); a.k.group.position.set(p.x, a.y || 0, p.z); a.home = p.heading; a.pace += ((p.walking && !a.eye && !waits ? 1 : 0) - a.pace) * Math.min(1, dt * 8); }
        // One that lies down turns its head, and its body only as far as the neck does not reach.
        const at = a.k.group.position, dx = a.eye ? a.eye.x - at.x : 0, dz = a.eye ? a.eye.z - at.z : 0, rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - a.home), Math.cos(Math.atan2(dx, dz) - a.home)), neck = a.k.doing === 'sleep' ? Math.max(-1, Math.min(1, rel)) : 0;
        if (a.eye) a.toward = [neck, Math.max(0, Math.min(.75, .8 * Math.atan2(a.eye.y - at.y - .35 * (a.size || 1), Math.hypot(dx, dz))))];
        const to = a.eye ? a.home + rel - neck : a.home, off = to - a.k.group.rotation.y;
        a.k.group.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 6);
        a.k.update(time, { walking: a.pace, noticed: Boolean(a.eye), toward: a.toward });
      }
    },
  };
}
