// The town's car (the person, 2026-12-15: 「做一台車子，把街道擴張到可以來回」): one car goes up and back on
// its asphalt road across the bottom of the map (level-layout.js ROAD; 「最下面真的開一條柏油道路，給車子開」
// 「車子不要開在紅磚路上」), east in the south lane, west in the north lane (drives on the right), turning
// round out past the map's edges. It gives way to the coach: anyone on the road ahead of it, it slows and
// waits until she is clear. Moved by update(dt) only (no clock of its own), so the same steps give the
// same places; the town calls it each frame while it is shown.
// Its look (the person, 2026-12-15: 「車子太陽春了，可以找個GLB?」「黄色计程车」): Kenney's Car Kit taxi
// (CC0, public/models/taxi/), loaded from url; until it has come (or if it cannot), a car of boxes.
// What it puts on the graphics card is its own (issue 665): the boxes are freed once the taxi is in, dispose()
// frees whichever look it has, and a taxi that arrives after dispose() is freed, never shown. The town
// (play-mode.js) owns the car for the page's life.
import { versioned } from '../../versioned.js?v=0.17.114';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { net, SOON } from '../../devices/net/index.js?v=0.17.114';
import { ROAD } from './level-layout.js?v=0.17.114';

export const CAR = Object.freeze({
  road: ROAD.z,                      // the middle of its road
  w: 1.4, l: 2.6, h: 1.4,           // body width and length, roof height (she is 1.65 m): the taxi, scaled to 1.4 m wide
  speed: 4.5,                       // metres a second (about 16 km/h)
  accel: 3,                         // how fast it starts and stops, m/s²
  ends: 30,                         // x where it turns round, past the map's edges (±24 m)
  offset: ROAD.lane / 2,            // its middle runs in the middle of its lane
  ahead: 4.5,                       // it stops for her when she is in its lane this far in front of its nose, or nearer
  slow: 1.2,                        // passing near her (on the middle line) it goes no faster than this, m/s
});
const BODY = .3;                    // her body's radius

// The loop: east in the south lane, a half circle at the east end, west in the north lane, a half
// circle at the west end. s: metres along it from the west end of the south lane.
const R = CAR.offset, STRAIGHT = CAR.ends * 2, LOOP = 2 * STRAIGHT + 2 * Math.PI * R;
export function carAt(s) {
  s = ((s % LOOP) + LOOP) % LOOP;
  const z0 = CAR.road;
  if (s < STRAIGHT) return { x: -CAR.ends + s, z: z0 + R, heading: Math.PI / 2 };
  s -= STRAIGHT;
  if (s < Math.PI * R) { const a = s / R; return { x: CAR.ends + R * Math.sin(a), z: z0 + R * Math.cos(a), heading: Math.PI / 2 + a }; }
  s -= Math.PI * R;
  if (s < STRAIGHT) return { x: CAR.ends - s, z: z0 - R, heading: -Math.PI / 2 };
  s -= STRAIGHT;
  const a = s / R; return { x: -CAR.ends - R * Math.sin(a), z: z0 - R * Math.cos(a), heading: -Math.PI / 2 + a };
}
export const CAR_LOOP = LOOP;

// Where someone at (x, z) is from the car: how far in front of its middle, how far beside it.
const seen = (car, who) => { const fx = Math.sin(car.heading), fz = Math.cos(car.heading), dx = who.x - car.x, dz = who.z - car.z; return { front: dx * fx + dz * fz, beside: Math.abs(dx * fz - dz * fx) }; };
// In its way: in its lane (her body within its width), from its tail to CAR.ahead in front of its nose.
export function inTheWay(car, who) {
  if (!who) return false;
  const { front, beside } = seen(car, who);
  return beside < CAR.w / 2 + BODY && front > -CAR.l / 2 - BODY && front < CAR.l / 2 + CAR.ahead;
}
// Near: beside its lane within 2 m, from its tail to 2 m in front: it slows down to pass her.
const near = (car, who) => { if (!who) return false; const { front, beside } = seen(car, who); return beside < 2 && front > -CAR.l / 2 && front < CAR.l / 2 + 2; };
// Touching: her body inside the car's outline.
export function touches(car, who) {
  if (!who) return false;
  const { front, beside } = seen(car, who);
  return Math.abs(front) < CAR.l / 2 + BODY && beside < CAR.w / 2 + BODY;
}

// Everything under root on the graphics card: geometries, materials and their pictures, each once.
function free(root) {
  const materials = new Set(), textures = new Set();
  root.traverse(o => { o.geometry?.dispose?.(); for (const m of [o.material].flat()) if (m) materials.add(m); });
  for (const m of materials) { for (const v of Object.values(m)) if (v?.isTexture) textures.add(v); m.dispose?.(); }
  for (const t of textures) t.dispose?.();
}

// The taxi's own files (its colour map lies beside it): with the release version too, or the browser keeps an old one.
export function carFiles() { const m = new THREE.LoadingManager(); m.setURLModifier(u => versioned(u)); return m; }
const loadCarModel = u => net.get(u, { priority: SOON, what: 'Taxi' }).then(data => new GLTFLoader(carFiles()).parseAsync(data, new URL('.', new URL(u, globalThis.location?.href)).href));
export function createCar({ lowPower = false, start = 0, url = null, onRuntime = () => {}, load = loadCarModel } = {}) {
  const car = new THREE.Group(); car.name = 'Yoga2Car';
  const boxes = new THREE.Group(); car.add(boxes);
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9452f, roughness: .45, metalness: .2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: .2, metalness: .3 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: .9 });
  const box = (w, h, l, material, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material); m.position.set(x, y, z); m.castShadow = !lowPower; boxes.add(m); return m; };
  // Its length runs along its own z: the nose at +z.
  box(CAR.w, .55, CAR.l, paint, 0, .55, 0);
  box(CAR.w * .9, .5, CAR.l * .52, glass, 0, 1.07, -.15);
  box(CAR.w * .92, .06, CAR.l * .5, paint, 0, CAR.h, -.15);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0b0, emissiveIntensity: .7 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xb0161b, emissive: 0x900000, emissiveIntensity: .5 });
  for (const x of [-.5, .5]) { box(.3, .14, .04, lamp, x, .66, CAR.l / 2 + .01); box(.3, .12, .04, tail, x, .68, -CAR.l / 2 - .01); }
  const wheel = new THREE.CylinderGeometry(.3, .3, .22, lowPower ? 10 : 16); wheel.rotateZ(Math.PI / 2);
  let wheels = [];
  for (const x of [-CAR.w / 2 + .05, CAR.w / 2 - .05]) for (const z of [-CAR.l * .32, CAR.l * .32]) { const w = new THREE.Mesh(wheel, tyre); w.position.set(x, .3, z); boxes.add(w); wheels.push(w); }
  // The taxi: its nose at +z like the boxes; scaled to CAR.w wide; its wheels are its own nodes (wheel-*) and turn.
  let disposed = false, look = boxes;
  if (url) load(url).then(gltf => {
    const taxi = gltf.scene;
    if (disposed) { free(taxi); onRuntime('car-model', { phase: 'dropped', code: 'late' }); return; }
    const size = new THREE.Box3().setFromObject(taxi).getSize(new THREE.Vector3());
    taxi.scale.setScalar(CAR.w / size.x);
    taxi.traverse(o => { if (o.isMesh) { o.castShadow = !lowPower; o.receiveShadow = true; } });
    wheels = []; taxi.traverse(o => { if (/^wheel-/.test(o.name)) wheels.push(o); });
    car.remove(boxes); free(boxes); car.add(taxi); look = taxi; onRuntime('car-model', { phase: 'ready', code: 'taxi' });
  }).catch(error => disposed || onRuntime('car-model', { phase: 'failed', code: String(error?.message || error).slice(0, 80) }));
  let s = start, speed = CAR.speed, waiting = false;
  const place = () => { const p = carAt(s); car.position.set(p.x, 0, p.z); car.rotation.y = p.heading; return p; };
  place();
  return {
    object: car,
    // One step of dt seconds; who: the coach's {x, z} (or null). Returns where it is and whether it waits.
    update(dt, who = null) {
      for (; dt > 0; dt -= .1) {
        const step = Math.min(dt, .1), now = carAt(s);
        waiting = inTheWay(now, who);
        const top = waiting ? 0 : near(now, who) ? CAR.slow : CAR.speed;
        speed = speed > top ? Math.max(top, speed - CAR.accel * 2 * step) : Math.min(top, speed + CAR.accel * step);
        // It never moves into her (she may walk in front of it at once): the step is checked first.
        if (touches(carAt(s + speed * step), who) && !touches(now, who)) speed = 0; else s += speed * step;
        for (const w of wheels) w.rotation.x += speed * step / .3;
      }
      return { ...place(), speed, waiting };
    },
    get state() { return { ...carAt(s), speed, waiting }; },
    /** Takes the car off the town and frees its look; a taxi still loading is freed when it comes. */
    dispose() { if (disposed) return; disposed = true; car.removeFromParent(); free(look); wheels = []; },
  };
}
