// 沙灘's show: beach volleyball, the coach against her double (a copy of the same coach model), then
// both come to the camera at sunset. Posing by two-joint reverse kinematics from hand and foot
// targets (the demo's own way); ball flights between the measured hand positions; sand puffs.
// Ported from WangChengYeh/Avatar demo/beach.js @ fdd5300 (lines 50–52, 109–149, 161–177); the
// timeline is in beach/timeline.js. Not ported: the swimsuit shader, lighting and close-up passes.
// During the show the venue sits at its own coordinates (the controller's offset is undone here).
import { bonesOf } from '../show-kit/bones.js?v=0.21.29';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { dressTwin, TWINS } from '../show-kit/twin.js?v=0.21.29';
import { V3, Q, rad, clamp, smooth, mix, X, Y, Z, axis, simOf, RALLY, CUT, END, POSE, blend, player, seg, es, rootAt, jumpAt, POINTS, CALL, SECONDS, CUTS, cutAt } from './beach/timeline.js?v=0.21.29';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.29';

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, std = (o) => new THREE.MeshStandardMaterial({ roughness: .9, ...o });

export default {
  id: 'beach', venue: 'shore', name: '沙灘排球', seconds: SECONDS, cuts: CUTS,
  get keyPoses() { return keyPosesOf(player('A').K, SECONDS, s => simOf(cutAt(s))); },
  assets: Object.freeze({ audio: 'beach' }),
  says: Object.freeze([]),
  async build({ rig, venue }) {
    const ox = venue?.mat?.x || 0, oz = venue?.mat?.z || 0, world = rig.stage.parent;
    if (venue?.group) venue.group.position.set(0, 0, 0);
    const A = player('A'), B = player('B'), PL = { A, B };
    // She is the coach on her stage; her double is a copy of the coach model on a stage of its own.
    // The practice mat (on the coach's stage, or left in the world in play mode) stays out of the match.
    const mat = world.getObjectByName('Yoga2PracticeMat'), matShown = mat?.visible;
    if (mat) mat.visible = false;
    A.g = rig.stage; A.B = rig.BONES;
    const twin = cloneSkinned(rig.model), stageB = new THREE.Group(); stageB.name = 'Yoga2ShowDouble'; stageB.add(twin); world.add(stageB);
    const undress = dressTwin(THREE, twin, TWINS.beach);
    twin.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
    B.g = stageB; B.B = bonesOf(twin);
    // The rest pose (the rig's calibrated T-pose, stage at the origin): each bone's local and world turn and place.
    const REST = {}, WORLD = {}, RP = {};
    rig.stage.position.set(0, 0, 0); rig.stage.quaternion.identity(); rig.stage.updateMatrixWorld(true);
    for (const [n, b] of Object.entries(A.B)) { REST[n] = b.quaternion.clone(); WORLD[n] = b.getWorldQuaternion(Q()); RP[n] = b.getWorldPosition(V3()); }
const BR = .105, ball = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512); const col = ['#ffd21f', '#1f5fd1', '#ffffff']; for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) { g.fillStyle = col[(k + j) % 3]; g.beginPath(); for (let i = 0; i <= 40; i++) { const y = i / 40 * 512; g.lineTo((k + j / 3) * 1024 / 6 + 90 * Math.sin(y / 512 * 6.28), y); } for (let i = 40; i >= 0; i--) { const y = i / 40 * 512; g.lineTo((k + (j + 1) / 3) * 1024 / 6 + 2 + 90 * Math.sin(y / 512 * 6.28), y); } g.fill(); g.save(); g.translate(k === 5 ? -1024 : 0, 0); g.fill(); g.restore(); } const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; const m = new THREE.Mesh(new THREE.SphereGeometry(BR, 40, 24), std({ map: tx, roughness: .5 })); m.castShadow = true; world.add(m); return m; })();
const PN = 900, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PN * 3), 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .032, vertexColors: true })); pts.frustumCulled = false; world.add(pts);
const bp = (P, n) => (P.B[n] || P.B[n.replace('Middle1', '')]).getWorldPosition(V3()), setQ = (P, n, q) => { const b = P.B[n]; if (!b || !WORLD[n]) return; b.parent.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(Q()); b.quaternion.copy(pq.invert().multiply(q).multiply(WORLD[n])); b.updateMatrixWorld(true); };
function limb(P, a, b, c, target, pole, base) {                         // 兩節的反向運動學：回傳兩節轉多少
  const S = bp(P, a), l1 = RP[a].distanceTo(RP[b]), l2 = RP[b].distanceTo(RP[c]), d = target.clone().sub(S), D = clamp(d.length(), Math.abs(l1 - l2) + .03, l1 + l2 - .002), dir = d.normalize(), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); pole = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, k).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - k * k))), wr = S.clone().addScaledVector(dir, D), a1 = E.clone().sub(S).normalize(), a2 = wr.sub(E).normalize();
  const r1 = RP[b].clone().sub(RP[a]).normalize().applyQuaternion(base), s1 = Q().setFromUnitVectors(r1, a1), r2 = RP[c].clone().sub(RP[b]).normalize().applyQuaternion(base).applyQuaternion(s1), q1 = s1.clone().multiply(base), q2 = Q().setFromUnitVectors(r2, a2).multiply(q1); return [q1, q2, a1, a2];
}
const CY = 1.25;
function pose(P, t) {
  const [ka, kb, u] = seg(P.K, t), cut = CUT.some((c) => c > ka[0] && c <= kb[0]) || (ka[0] < END && kb[0] >= END), p = blend(POSE[ka[1]], POSE[kb[1]], cut ? 0 : es(u)), [x, z] = rootAt(P, t), dt = 1 / 60, [x0, z0] = rootAt(P, t - dt), [x1, z1] = rootAt(P, t + dt), vx = (x1 - x0) / 2 / dt, vz = (z1 - z0) / 2 / dt, sp0 = Math.hypot(vx, vz), sp = sp0 > 9 ? 0 : sp0;
  const [fa, fb, fu] = seg(P.F, t), yaw = rad(mix(fa[2 - 1], fb[1], (CUT.some((c) => c > fa[0] && c <= fb[0]) || (fa[0] < END && fb[0] >= END)) ? 0 : es(fu))), Yq = axis(Y, yaw), loc = (v) => V3(...v).applyQuaternion(Yq), lift = jumpAt(P, t), air = smooth(0, .1, lift), wk = smooth(.15, 1.2, sp) * (1 - air);
  const bob = .02 * Math.sin(t * 2.2 + (P.sgn > 0 ? 2 : 0)) * (1 - wk) * .35, ph = P.dist[clamp(Math.round(t * 60), 0, P.dist.length - 1)] / 1.05 * 2 * Math.PI, drop = p.drop + .035 * wk + .012 * wk * Math.cos(2 * ph) - bob * .4;
  const root = V3(x, lift - drop, z).add(loc([0, 0, -p.hb])); P.g.position.copy(root); P.g.quaternion.copy(Yq); for (const [n, b] of Object.entries(P.B)) b.quaternion.copy(REST[n]); P.g.updateMatrixWorld(true);
  const le = rad(p.lean + 5 * wk), tw = rad(p.twist), tilt = (f, g) => Yq.clone().multiply(axis(Y, tw * g)).multiply(axis(X, le * f + bob * .3)); setQ(P, 'Hips', tilt(.45, .25)); setQ(P, 'Spine', tilt(.6, .5)); setQ(P, 'Spine1', tilt(.8, .8)); const S2 = tilt(1, 1); setQ(P, 'Spine2', S2);
  const look = P.look, hd = bp(P, 'Head'), dl = look.clone().sub(hd).applyQuaternion(Yq.clone().invert()), hy = clamp(Math.atan2(dl.x, dl.z), -1.0, 1.0), hp = clamp(Math.atan2(dl.y, Math.hypot(dl.x, dl.z)), -.35, .75), HQ = Yq.clone().multiply(axis(Y, hy)).multiply(axis(X, -hp + rad(p.nod))); setQ(P, 'Neck', S2.clone().slerp(HQ, .45)); setQ(P, 'Head', S2.clone().slerp(HQ, .92));
  for (const [s, m] of [['Left', 1], ['Right', -1]]) { const v = m > 0 ? p.L.slice() : p.R.slice(); if (ka[1] === 'wave' && kb[1] === 'wave' && m < 0) v[0] += .08 * Math.sin(t * 9); if ((ka[1] === 'clap' || kb[1] === 'clap') && u < .95 && ka[0] >= END) v[0] += .035 + .035 * Math.sin(t * 17);
    const sw = wk * (p.lean < 12 ? .13 : .04) * Math.sin(ph) * m; setQ(P, s + 'Shoulder', S2.clone().multiply(axis(Z, m * rad(26) * smooth(-.05, .34, v[1]))).multiply(axis(Y, -m * rad(14) * smooth(.12, .34, v[2]))));
    const N = bp(P, 'Neck'), tg = N.add(loc([m * v[0], v[1], v[2] - sw])), [q1, q2, a1, a2] = limb(P, s + 'Arm', s + 'ForeArm', s + 'Hand', tg, loc([m * v[6], v[7], v[8]]), S2); const palm = V3(0, -1, 0).applyQuaternion(q2), want = loc([m * v[3], v[4], v[5]]); for (const o of [palm, want]) o.addScaledVector(a2, -o.dot(a2)); let tr = want.lengthSq() > .02 && palm.lengthSq() > .01 ? Math.atan2(palm.clone().cross(want).dot(a2), palm.dot(want)) : 0; tr = clamp(tr, -2, 2);
    setQ(P, s + 'Arm', axis(a1, tr * .25).multiply(q1)); setQ(P, s + 'ForeArm', axis(a2, tr * .6).multiply(q2)); setQ(P, s + 'Hand', axis(a2, tr).multiply(q2)); }
  const dir = sp > .05 ? V3(vx / sp, 0, vz / sp) : V3(), amp = Math.min(.27, .13 * sp) * wk, HQh = tilt(.25, .1);
  for (const [s, m] of [['Left', 1], ['Right', -1]]) { const f = m > 0 ? p.fl : p.fr, c = ph + (m > 0 ? 0 : Math.PI), w = mix(p.w, .12, wk * .6), an = RP[s + 'Foot'].y, toe = rad(Math.max(p.toe * Math.max(air, p.toe < 40 ? 1 : 0), m < 0 ? p.rtoe : 0)), lf = .13 * wk * Math.max(0, -Math.sin(c)) * Math.min(1, sp / 2); const tg = V3(x, lift + an + lf + p.tuck * air * (m < 0 ? 1 : .7) + .10 * Math.sin(toe) * (1 - air * .5), z).add(loc([m * w, 0, f * (1 - wk)])).addScaledVector(dir, amp * Math.cos(c));
    const kn = loc([m * .22, 0, 1]), [q1, q2] = limb(P, s + 'UpLeg', s + 'Leg', s + 'Foot', tg, kn, HQh); setQ(P, s + 'UpLeg', q1); setQ(P, s + 'Leg', q2); setQ(P, s + 'Foot', Yq.clone().multiply(axis(Y, m * .12)).multiply(axis(X, toe))); }
  P.x = x; P.z = z; P.g.updateMatrixWorld(true);
}
    // Where the ball is in hand, measured on the pose.
function touch(P, kind) { const L = bp(P, 'LeftHand'), R = bp(P, 'RightHand'), f = V3(0, 0, 1).applyQuaternion(P.g.quaternion), lm = bp(P, 'LeftHandMiddle1'), rm = bp(P, 'RightHandMiddle1'); if (kind === 'dig' || kind === 'dive') return L.add(R).multiplyScalar(.5).add(bp(P, 'LeftForeArm').add(bp(P, 'RightForeArm')).multiplyScalar(.5)).multiplyScalar(.5).add(V3(0, BR + .035, 0)).addScaledVector(f, .03); if (kind === 'set') return lm.add(rm).multiplyScalar(.5).add(V3(0, .06, 0)).addScaledVector(f, .10); if (kind === 'hold') return lm.add(V3(0, BR + .02, 0)); return rm.add(V3(0, .05, 0)).addScaledVector(f, BR + .015); }
const G = 9.8, fly = (a, b, T, s, o) => { const u = s / T; o.lerpVectors(a, b, u); o.y += .5 * G * T * T * u * (1 - u); return o; };
const HITS = []; let held = null;
function ballAt(t, o = V3()) {                                           // 比賽時間 t 球在哪裡；held：還在手上
  held = null; let r = 2; while (r > 0 && t < CUT[r]) r--; const R = RALLY[r], P = R[0], s = P[0] - .92;
  if (t >= END) { held = 'A'; return o; } if (t < s) { held = P[1]; return o; } if (t < P[0]) return fly(P.toss, P.p, .92, t - s, o);
  for (let i = 0; i < R.length - 1; i++) if (t < R[i + 1][0]) return fly(R[i].p, R[i + 1].p, R[i + 1][0] - R[i][0], t - R[i][0], o);
  const g = R.at(-1), a = t - g[0], d = g.p.clone().sub(R.at(-2).p).setY(0).normalize(), far = 1.3 * (1 - Math.exp(-a * 1.8)); o.copy(g.p).addScaledVector(d, far); let b = a, hh = .32, T = .5; while (b > T && T > .06) { b -= T; T *= .55; hh *= .3; } o.y = BR + (T > .06 ? hh * 4 * (b / T) * (1 - b / T) : 0); return o;
}

    // Camera (video time), the demo's 16:9 shots, those with the net before her moved to her own side of it (x < 0; issue 3068); upright screens widen the view so both players stay in.
const at = (P, dx, y, dz, ly, fov, dy = 0) => ({ pos: [P.x + dx, y, P.z + dz], look: [P.x + dy, ly, P.z], fov }), bl = () => ball.position, wide = (s) => ({ pos: [1.2 + .25 * bl().x, 2.3, 7.6], look: [.38 * bl().x, 1.45 + .15 * Math.max(0, bl().y - 2), 0], fov: 44 });
const SHOTS = [[0, (s) => ({ pos: [-7.5 + .75 * s, 3.4 - .25 * s, 10.5 - .5 * s], look: [-2 - .3 * s, 1.9 - .1 * s, -2], fov: 48 })], [4.0, (s) => at(A, 2.2 - .06 * s, 1.35, 1.5 - .05 * s, 1.13, 40)], [6.4, (s) => at(A, 1.0 - .03 * s, 1.5, .75, 1.46, 28)], [8.0, (s) => ({ pos: [-8.0, 1.9, 1.5], look: [0, 1.75, 0], fov: 44 })], [9.7, wide], [14.1, (s) => ({ pos: [-3.2 + .1 * s, 1.35, 4.1], look: [A.x * .6 - 1.1, 1.5, 0], fov: 44 })], [15.35, () => ({ pos: [-1.7, .8, 2.9], look: [-.8, 1.85, 0], fov: 46 })], [16.15, () => ({ pos: [-2.6, 1.9, 6.4], look: [-.3, 1.5, 0], fov: 44 })], [17.0, (s) => at(A, .3, 1.3, 3.3 - .1 * s, 1.22, 40)],
  [20.2, (s) => ({ pos: [8.0, 1.9, 1.6], look: [0, 1.75, 0], fov: 44 })], [23.0, wide], [24.6, (s) => ({ pos: [-4.0 + .3 * s, 1.1, 3.9], look: [A.x * .7 - .6, 1.5, 0], fov: 44 })], [25.9, () => ({ pos: [1.7, .95, 2.8], look: [-.9, 1.85, 0], fov: 46 })], [26.55, (s) => ({ pos: [2.2, .8, 4.2], look: [3.9, .85 + .5 * s, .4], fov: 44 })], [27.7, wide], [31.2, (s) => ({ pos: [-3.6 + .5 * s, 1.2, 3.7], look: [-1.4, 1.6, 0], fov: 44 })], [32.6, (s) => ({ pos: [2.6, 1.5, 4.2], look: [.4, 1.5, -.2], fov: 46 })], [34.3, (s) => at(A, .4, 1.3, 2.7 - .08 * s, 1.3, 36)],
  [36.4, (s) => at(A, 1.6, 1.3, 1.9 - .1 * s, 1.2, 42)], [37.6, () => ({ pos: [-8.0, 1.9, 1.5], look: [0, 1.75, 0], fov: 44 })], [39.3, wide], [42.65, (s) => ({ pos: [-2.4, .75, 4.1], look: [-4.2, .9 + .3 * s, .5], fov: 46 })], [44.0, (s) => ({ pos: [-3.5 + .5 * s, 1.1, 3.8], look: [-1.8, 1.6, 0], fov: 46 })], [45.35, (s) => { const a = -1.0 + .30 * s; return { pos: [-1.0 + 2.9 * Math.sin(a), .9 + .12 * s, 2.9 * Math.cos(a)], look: [-.95, 1.72, 0], fov: 46 }; }], [48.35, () => ({ pos: [-4.3, 1.1, 2.7], look: [-.3, 1.1, .2], fov: 50 })], [49.4, (s) => at(A, .4, 1.25, 3.2 - .12 * s, 1.25, 40)],
  // The sunset, one shot: it stands till 56.4 and then draws back (another shot there lasted .4 s of the show, and the picture hopped).
  [END + 2.1, (s0, s = Math.max(0, s0 + END + 2.1 - 56.4)) => ({ pos: [-2.2, 1.5 + .12 * s, 9.0 + .5 * s], look: [-2.2, 1.35 + .1 * s, 5.2], fov: 42 })]];
    const camAt = (t) => { let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1][0]) i++; return SHOTS[i][1](t - SHOTS[i][0]); };

    function effects(t) {
  const p = pg.attributes.position, c = pg.attributes.color; let n = 0; const puff = (s0, x, z, N, v, seed) => { const a = t - s0; if (a < 0 || a > .8) return; for (let i = 0; i < N && n < PN; i++) { const th = hash(seed + i) * 6.283, r = v * (.2 + .8 * hash(seed + i + .3)), h = v * 1.3 * hash(seed + i + .6), y = h * a * 1.6 - 4.9 * a * a; if (y < 0) continue; p.setXYZ(n, x + Math.cos(th) * r * a, y + .02, z + Math.sin(th) * r * a); const k = .6 + .3 * hash(i); c.setXYZ(n, k, k * .82, k * .55); n++; } };
  RALLY.forEach((R, r) => R.forEach(([s, w, kind, x, z], i) => { if (w === 'G') puff(s, x, z, 140, 1.9, r * 90); if (kind === 'dive') puff(s - .1, PL[w].x, PL[w].z, 160, 2.2, i * 33); if (kind === 'spike') { puff(s + .32, x, z, 60, 1.2, i * 7); puff(s - .32, x + PL[w].sgn * .3, z, 60, 1.2, i * 9); } }));
  for (let i = n; i < PN; i++) p.setXYZ(i, 0, -9, 0); p.needsUpdate = c.needsUpdate = true;
    }
    // prepare(): how far each walked (for the steps), where the ball is at each hit.
  for (const P of [A, B]) { P.look = V3(0, 1.6, 0); P.dist = [0]; for (let i = 1; i <= 62 * 60; i++) { const [a, b] = rootAt(P, i / 60), [c, d] = rootAt(P, (i - 1) / 60), l = Math.hypot(a - c, b - d); P.dist.push(P.dist.at(-1) + (l > .2 ? 0 : l)); } }
  for (const R of RALLY) { for (const c of R) { const [t, w, kind, x, z] = c; if (w === 'G') c.p = V3(x, BR, z); else { pose(PL[w], t); c.p = touch(PL[w], kind); } } const [t, w] = R[0]; pose(PL[w], t - .92); R[0].toss = touch(PL[w], 'hold'); }

    const CAM = V3(); let lastCam = null;
    return {
      frame(sec, aspect) {
        const t = cutAt(Math.min(sec, SECONDS - 1e-3)), s = simOf(t);
        ballAt(s, ball.position); CAM.fromArray(lastCam?.pos || [0, 1.6, 8]);
        for (const P of [A, B]) { const r = RALLY.findIndex((R, i) => s >= CUT[i] && s < CUT[i + 1]), g = RALLY[r]?.at(-1)[0] ?? END, cam = P === A && (s < 7.9 || s > g + .5) || s >= END; P.look.copy(cam ? CAM : held ? V3(held === P.id ? P.x - P.sgn * 4 : PL[held].x, 1.45, 0) : ball.position); pose(P, s); }
        if (held) ball.position.copy(touch(PL[held], 'hold')); ball.rotation.set(s * 5, 0, held ? 0 : s * 7); if (held) ball.rotation.set(.4, .6, 0); ball.visible = s < END;
        effects(s);
        const c = camAt(t); lastCam = c;
        let fov = c.fov;
        // Upright: the camera slides towards her (the rally's far side may leave the picture).
        if (aspect < 1) { const d = (A.x - c.look[0]) * .5; c.look = [c.look[0] + d, c.look[1], c.look[2]]; c.pos = [c.pos[0] + d * .6, c.pos[1], c.pos[2]]; }
        if (aspect < 1) { const h = 2 * Math.atan(Math.tan(rad(fov) / 2) * 16 / 9); fov = Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) * .62 / aspect))); }
        const n = POINTS.filter((p) => t > p + .2 && CUTS.some(([a, b]) => p >= a && p < b) /* only what was played here: the second rally is cut out, and the score went from 1 to 2 by itself (issue 2656) */).length, board = smooth(7.6, 8.2, t) * smooth(52.6, 52.2, t) > .5 ? `教練 ${n}　：　0 分身` : '';
        let caption = '';
        POINTS.forEach((p, i) => { const a = t - p - .25; if (a > 0 && a < 2) caption = CALL[i]; });
        if (t > 43.1 && t < 44.6) caption = '救到了！';
        if (t > .6 && t < 3.9 || t > 57) caption = '沙灘排球';
        return {
          // The controller shifts by the venue's mat; the venue is at its own place during the show.
          camera: { pos: [c.pos[0] + ox, c.pos[1], c.pos[2] + oz], look: [c.look[0] + ox, c.look[1], c.look[2] + oz], fov },
          caption, banner: board, venue: { t, eve: t >= END + 2.1 },
        };
      },
      probe: () => ({ double: B.B.Head?.getWorldPosition(V3()) }),
      dispose() {
        undress(); world.remove(stageB, ball, pts); ball.geometry.dispose(); ball.material.map?.dispose(); ball.material.dispose(); pg.dispose(); pts.material.dispose();
        if (venue?.group) venue.group.position.set(-ox, 0, -oz);
        if (mat) mat.visible = matShown;
      },
    };
  },
};
