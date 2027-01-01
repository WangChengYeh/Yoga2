// 擂台's show: the women's wrestling title match of the Avatar wrestle demo. She (A, the coach) wrestles
// ROXY (B, a copy of the coach model, blonde): lock-up, whip to the ropes and lariat, dropkick, scoop slam and
// a pin to two, the backdrop suplex, the splash from the top turnbuckle, the three count, the belt
// and confetti. Hands grab the other body by two-joint reverse kinematics; the near rope gives when
// she is thrown into it; the crowd cheers at the big moments. Ported from WangChengYeh/Avatar
// demo/wrestle.js @ fdd5300 (lines 123–152, 157–165); the timeline is in wrestle/timeline.js.
// Not ported: the ring gear (suits, boots), the ambient occlusion pass, the screen flashes.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { dressTwin, TWINS } from '../show-kit/twin.js?v=0.21.26';
import { headUp, restInverse } from '../show-kit/head-up.js?v=0.21.26';
import { createShowRig, captureRest } from '../coach/show/show-rig.js?v=0.21.26';
import { POSE, KA, KB, E, FALLS, HARD, HOLDS, moment, LAG, CALLS, POST, SECONDS, HERO, FOE, ease } from './wrestle/timeline.js?v=0.21.26';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.26';

const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, u) => a + (b - a) * u, rad = THREE.MathUtils.degToRad;
const std = (o) => new THREE.MeshStandardMaterial({ roughness: .7, ...o });
const C = POST - .2;

export default {
  id: 'wrestle', venue: 'ring', name: '女子摔角', seconds: SECONDS,
  get keyPoses() { return keyPosesOf(KA, SECONDS); },
  assets: Object.freeze({ audio: 'wrestle' }),
  // The ring announcer and the referee's counts, spoken on the device.
  says: Object.freeze([[0.2, '女子摔角冠軍賽'], [E.pin1[0], '一'], [E.pin1[1], '二'], [E.pin2[0], '一'], [E.pin2[1], '二'], [E.pin2[2], '三！'], [E.win + .4, '冠軍，Luna！']]),
  async build({ rig, venue }) {
    const world = rig.stage.parent;
    rig.setOffset(0, 0);
    const mat = world.getObjectByName('Yoga2PracticeMat'), matShown = mat?.visible;
    if (mat) mat.visible = false;
    // ROXY: a copy of the coach model (in the T-pose the rig calibrated), with a rig of its own.
    const twin = cloneSkinned(rig.model), stageB = new THREE.Group(); stageB.name = 'Yoga2ShowFoe'; stageB.add(twin); world.add(stageB);
    const undress = dressTwin(THREE, twin, TWINS.foe);
    twin.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; } });
    const rigB = createShowRig({ model: twin, stage: stageB, rest: captureRest(twin) }); rigB.begin();
    const actor = (R, keys) => { R.stage.updateMatrixWorld(true); return { rig: R, keys, BONES: R.BONES, PQ: R.compile(POSE), WINV: restInverse(R.BONES), HIP: V(), HEAD: V(), yaw: 0 }; };
    const A_ = actor(rig, KA), B_ = actor(rigB, KB);
    // Avatar applyAt(c, t): each bone at its own lag; hips at (x, z), facing yaw, at the scripted height off the feet.
    const qt = Q(), hipsNow = V();
    function applyAt(c, t) {
      const [[, , P], [, , N], lin, u] = moment(c.keys, t), w = N.hip || P.hip ? lin : u, at_ = {};
      const turn = n => { const lag = LAG(n), [[, pa], [, pb], , k] = at_[lag] ||= moment(c.keys, t - lag); return qt.copy(c.PQ[pa][n]).slerp(c.PQ[pb][n], k); };
      c.yaw = mix(P.yaw, N.yaw, u);
      const up = c.rig.apply(turn, mix(P.x, N.x, w), mix(P.z, N.z, w), c.yaw);
      c.rig.where('Hips', hipsNow); const H = hipsNow.y, stand = H + up;
      const k = P.hip && N.hip ? (P.hip > N.hip ? lin * lin : 1 - (1 - lin) ** 2) : N.hip && N.hip < stand ? lin * lin : lin;
      c.rig.lift(mix(P.hip ?? stand, N.hip ?? stand, k) - H);
      headUp(c);
      c.rig.where('Hips', c.HIP); c.rig.where('Head', c.HEAD); c.HEAD.y += .05;
    }
const spin = (x, q) => { const pq = x.parent.getWorldQuaternion(Q()); x.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); x.updateMatrixWorld(true); };
const CHAIN = { LeftHand: ['LeftArm', 'LeftForeArm'], RightHand: ['RightArm', 'RightForeArm'] };
function grab(c, limb, goal, w) {
  const U = c.BONES[CHAIN[limb][0]], Lo = c.BONES[CHAIN[limb][1]], T = c.BONES[limb], p = U.getWorldPosition(V()), m = Lo.getWorldPosition(V()), e = T.getWorldPosition(V()), g = e.clone().lerp(goal, w); g.add(p.clone().sub(g).setLength(.07 * w));
  const l1 = p.distanceTo(m), l2 = m.distanceTo(e), d = clamp(p.distanceTo(g), Math.abs(l1 - l2) + .02, l1 + l2 - .004), ang = (x, y, z) => Math.acos(clamp((x * x + y * y - z * z) / (2 * x * y), -1, 1)), was = ang(l1, l2, p.distanceTo(e)), ax = V().crossVectors(m.clone().sub(p), e.clone().sub(m));
  if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); ax.normalize(); spin(Lo, Q().setFromAxisAngle(ax, was - ang(l1, l2, d))); spin(U, Q().setFromUnitVectors(T.getWorldPosition(V()).sub(p).normalize(), g.sub(p).normalize())); }
const belt = new THREE.Group(); { const gold = std({ color: 0xffc83a, metalness: .85, roughness: .28 }), strap = new THREE.Mesh(new THREE.BoxGeometry(.95, .10, .012), std({ color: 0x141414 })), plate = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .03, 40).rotateX(Math.PI / 2), gold), star = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .04, 5).rotateX(Math.PI / 2), std({ color: 0xc31f5b, metalness: .4, roughness: .3 })); belt.add(strap, plate, star); for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.BoxGeometry(.13, .13, .025), gold); k.position.x = s * .24; belt.add(k); } belt.visible = false; world.add(belt); }
const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(.06, .04), new THREE.MeshBasicMaterial({ side: 2 }), 420); { const c = new THREE.Color(); for (let i = 0; i < 420; i++) bits.setColorAt(i, c.setHex([0xffd24a, 0xff4f9a, 0x46b4ff, 0xffffff, 0x7be06a][i % 5])); bits.frustumCulled = false; world.add(bits); }
const hash = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); }, ob = new THREE.Object3D();
    const key = venue?.key;
    function poseAt(t) {
      applyAt(A_, t); applyAt(B_, t); const who = { A: A_, B: B_ };
      for (const [t0, t1, by, limb, bone] of HOLDS) if (t > t0 && t < t1) { const w = ease(clamp(Math.min(t - t0, t1 - t) / .2)); grab(who[by], limb, who[by === 'A' ? 'B' : 'A'].BONES[bone].getWorldPosition(V()), w); }
      belt.visible = t >= E.win; if (belt.visible) { const p = A_.BONES.LeftHand.getWorldPosition(V()), q = A_.BONES.RightHand.getWorldPosition(V()); belt.position.copy(p).add(q).multiplyScalar(.5); belt.position.y += .12; belt.position.z += .06; belt.rotation.set(0, rad(A_.yaw), 0); }
      for (let i = 0; i < 420; i++) { const s = t - E.win - hash(i) * 1.5; ob.position.set((hash(i + 9) - .5) * 9, s < 0 ? -50 : 5.5 - ((s * (.8 + .5 * hash(i + 5))) % 5.4), (hash(i + 3) - .5) * 9); ob.rotation.set(t * 3 + i, t * 2 + i, 0); ob.updateMatrix(); bits.setMatrixAt(i, ob.matrix); } bits.instanceMatrix.needsUpdate = true;
      if (key) key.target.position.set((A_.HIP.x + B_.HIP.x) / 2, 0, 0);
    }
    // Camera (the demo's shots, around the two; a shake when someone lands hard).
const near = (az, d, y, look, fov) => () => { const m = A_.HIP.clone().lerp(B_.HIP, .5), k = rad(az); return { pos: [m.x + d * Math.sin(k), y, m.z + d * Math.cos(k)], look: [m.x, look, m.z], fov }; }, sweep = (a0, a1, dur, ...r) => (s) => near(mix(a0, a1, clamp(s / dur)), ...r)();
const SHOTS = [[0, (s) => ({ pos: [-7 + 1.6 * s, 4.6 - .9 * s, 8.5 - .9 * s], look: [0, .9, 0], fov: 42 })], [1.9, sweep(-20, 10, 2.4, 3.6, 1.25, 1.0, 38)], [4.3, (s) => ({ pos: [.6, 1.6, 5.6], look: [.7, .95, 0], fov: 46 })], [5.35, sweep(-25, -5, 1.1, 4.2, .75, .9, 40)], [6.6, (s) => ({ pos: [A_.HEAD.x + .7, 1.35, A_.HEAD.z + 2.2 - .15 * s], look: [A_.HEAD.x, 1.45, A_.HEAD.z], fov: 36 })], [7.7, sweep(25, 5, 1.9, 3.8, 1.0, .85, 40)], [9.7, sweep(-30, 15, 2.4, 3.6, 1.3, .7, 38)], [12.1, sweep(30, 5, 1.6, 3.3, .7, .95, 42)], [13.7, sweep(-40, -15, 1.8, 2.4, .55, .3, 38)], [15.5, sweep(5, -10, 2.2, 4.0, 1.1, .85, 42)], [18.0, sweep(-30, 5, 2.0, 3.6, .8, 1.05, 46)], [20.0, sweep(20, 10, 1.2, 3.4, .8, .4, 38)], [21.2, (s) => ({ pos: [-.6 - .1 * s, .9, -.6 + .4 * s], look: [-C, 2.0, -C], fov: 52 })], [22.55, (s) => ({ pos: [.9, 1.3, -3.4 + 5.2], look: [-1.5, 1.15, -1.5], fov: 56 })], [E.splash + .3, sweep(60, 25, 2.6, 2.5, .6, .3, 38)], [E.win, (s) => ({ pos: [.9 - .25 * s, 1.0 + .06 * s, 3.4 + .25 * s], look: [0, 1.35, .3], fov: 42 })]];
    // Upright, near enough to her as every show (player.js keepBig), the dropkick from the side had no ROXY in it: over her shoulder, both are.
    const KICKED = sweep(-62, -50, 1.9, 3.8, 1.3, .95, 40);
    function cameraAt(t, upright = false) {
      let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1][0]) i++; const c = (upright && i === 5 ? KICKED : SHOTS[i][1])(t - SHOTS[i][0]);
      let k = 0; for (const x of FALLS) if (t >= x && t < x + .35) k = Math.max(k, (HARD.includes(x) ? .035 : .018) * (1 - (t - x) / .35));
      c.pos = [c.pos[0] + k * .5 * Math.cos(t * 83), c.pos[1] + k * Math.sin(t * 95), c.pos[2]];
      return { ...c, i };
    }
    return {
      frame(sec, aspect) {
        const t = Math.min(sec, SECONDS - 1e-3);
        poseAt(t);
        const c = cameraAt(t, aspect < 1);
        let fov = c.fov;
        // Upright screens: the opening crane looks at the two, the other shots lean a little towards her;
        // a wider lens keeps both in (capped).
        if (aspect < 1) { c.look = c.i === 0 ? [(A_.HIP.x + B_.HIP.x) / 2, .9, 0] : [mix(c.look[0], A_.HIP.x, .25), c.look[1], mix(c.look[2], A_.HIP.z, .25)]; const h = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 16 / 9); fov = Math.min(80, 2 * Math.atan(Math.tan(h / 2) * .75 / aspect) * 180 / Math.PI); }
        // The demo's overlay as words.
        let caption = '', banner = '';
        if (t < 1.9) { banner = '女子摔角冠軍賽'; caption = `${HERO}  對  ${FOE}`; }
        else if (t < E.win) { const m = Math.floor(8 * 60 + t); banner = `${HERO}　${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}　${FOE}`; }
        for (const [x, n, by] of CALLS) if (t > x && t < x + 1.5) caption = by ? `${by === 'A' ? HERO : FOE}：${n}` : n;
        for (const list of [E.pin1, E.pin2]) list.forEach((x, i) => { const u = t - x; if (u >= 0 && u < .62) caption = String(i + 1); });
        if (t > 15.35 && t < 16.4) caption = '掙脫！';
        if (t > E.win + .3) { banner = 'WINNER'; caption = HERO; }
        const cheer = Math.max(t > E.bell ? 1 : 0, ...[...FALLS, E.drop].map((x) => t > x ? clamp(1 - (t - x) / 1.6) : 0));
        const push = t > 5 && t < 5.45 ? Math.round(clamp(B_.HIP.x - 2.5, 0, .4) * 100) / 100 : 0;
        return { camera: { pos: c.pos, look: c.look, fov }, caption, banner, venue: { t, cheer, push, cam: t < 1.9 ? [0, 0, 0] : c.pos } };
      },
      probe: () => ({ foe: B_.HEAD.clone() }),
      dispose() {
        undress(); world.remove(stageB, belt, bits);
        belt.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); bits.geometry.dispose(); bits.material.dispose();
        const o = rig.offset?.() || { x: 0, z: 0 }; rig.setOffset(venue?.mat?.x || o.x, venue?.mat?.z || o.z);
        if (mat) mat.visible = matShown;
      },
    };
  },
};
