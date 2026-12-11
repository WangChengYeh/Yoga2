// 夜市's show: the street fight of the Avatar fighter demo. She (A, the coach) fights NOVA (B, a copy of
// the coach model): rounds of punches and kicks, blocks, a super move, a sweep, the slowed K.O. and
// her win. Each bone follows the script a little later or earlier than the hips (the demo's lag);
// at each hit the striking hand or foot reaches the spot by two-joint reverse kinematics, the one
// hit sways, sparks, a shock ring, sweat and dust fly; hits stop the picture for a moment.
// Ported from WangChengYeh/Avatar demo/fighter.js @ fdd5300 (lines 32–33, 43, 231–263, 279–317,
// 322–330, 339–354); the timeline is in fighter/timeline.js. Not ported: the fighters' faces,
// costumes, hair and cloth, contact and footing passes, depth of field, bloom, motion blur.
// During the show the street sits at its own coordinates (the controller's offset is undone here).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { dressTwin } from '../show-kit/twin.js?v=0.15.21';
import { createShowRig, captureRest } from '../show-rig.js?v=0.15.21';
import { POSE, KEYS, FOEKEYS, HITS, CALLS, FALLS, timeline, KO, hpA, hp, combo, LAG, moment, calm, DUEL, warp, STOPS, SECONDS, HERO, FOE } from './fighter/timeline.js?v=0.15.21';

function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3();

export default {
  id: 'fighter', venue: 'street', name: '夜市格鬥', seconds: SECONDS,
  assets: Object.freeze({ audio: 'fighter' }),
  // The announcer, spoken on the device at the fight's own seconds.
  says: Object.freeze([[3.1, '第一回合'], [3.95, '開打！'], [KO + 1.5, 'K.O.！'], [51.2, 'Luna 獲勝！']]),
  async build({ rig, venue }) {
    const ox = venue?.mat?.x || 0, oz = venue?.mat?.z || 0, world = rig.stage.parent;
    if (venue?.group) venue.group.position.set(0, 0, 0);
    rig.setOffset(0, 0);
    // The practice mat (on the coach's stage, or left in the world in play mode) stays out of the fight.
    const mat = world.getObjectByName('Yoga2PracticeMat'), matShown = mat?.visible;
    if (mat) mat.visible = false;
    // NOVA: a copy of the coach model (already in the T-pose the rig calibrated), on a stage of its own.
    const twin = cloneSkinned(rig.model), stageB = new THREE.Group(); stageB.name = 'Yoga2ShowFoe'; stageB.add(twin); world.add(stageB);
    const undress = dressTwin(THREE, twin, { top: 0x8e44d6, legs: 0x1fa39a, hair: 0x15110f, skin: [0.78, 0.64, 0.52] }); // NOVA: black hair, tanned; purple top, teal tights
    twin.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; } });
    const rigB = createShowRig({ model: twin, stage: stageB, rest: captureRest(twin) }); rigB.begin();
    const actor = (R, keys, foe) => {
      const a = { rig: R, keys, foe, BONES: R.BONES, PQ: R.compile(POSE), WINV: {}, HIP: V(), HEAD: V() };
      R.stage.updateMatrixWorld(true); for (const [n, b] of Object.entries(R.BONES)) a.WINV[n] = b.getWorldQuaternion(Q()).invert();
      return a;
    };
    const A_ = actor(rig, KEYS, false), B_ = actor(rigB, FOEKEYS, true);
    // Avatar applyAt(a, t): every bone at its own lag, stand at x facing yaw; hips at the scripted height when airborne.
    const qt = new THREE.Quaternion(), hipsNow = V();
    function applyAt(a, t) {
      const [[, , A], [, , B], lin, u] = moment(a.keys, t), w = B.linear || B.hip || A.hip ? lin : u, at_ = {};
      const turn = n => { const lag = LAG(n), [[, pa], [, pb], , k] = at_[lag] ||= moment(a.keys, t - lag); return qt.copy(a.PQ[pa][n]).slerp(a.PQ[pb][n], k); };
      const yaw = A.yaw + (B.yaw - A.yaw) * (B.linear ? lin : u);
      const up = a.rig.apply(turn, A.x + (B.x - A.x) * w, 0, yaw);
      a.rig.where('Hips', hipsNow); const H = hipsNow.y, stand = H + up, from = A.hip ?? stand, to = B.hip ?? stand;
      const k = A.hip && B.hip ? (A.hip > B.hip ? lin * lin : lin) : B.hip ? (B.hip < stand ? lin * lin : 1 - (1 - lin) ** 2) : A.hip ? lin * lin : lin;
      a.rig.lift(from + (to - from) * k - H);
      headUp(a);
      a.rig.where('Hips', a.HIP); a.rig.where('Head', a.HEAD); a.HEAD.y += 0.07;
    }
    // Head up, eyes on the other (the person, 2026-12-12: 「格鬥時的頭好像駝背」): the poses bend the
    // spine forward and the head went with it, drooping. While the chest is fairly upright, most of
    // the head's forward tip is taken back at the neck; a head thrown back (a hit) stays as it is,
    // and so does a body bent double, flying or down.
    const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), turned = n => n.getWorldQuaternion(Q());
    function headUp(a) {
      const now = name => turned(a.BONES[name]).multiply(a.WINV[name]);
      if (UP.clone().applyQuaternion(now('Spine2')).y < 0.6) return;
      const up = UP.clone().applyQuaternion(now('Head')), ahead = FWD.clone().applyQuaternion(now('Hips')); ahead.y = 0;
      if (ahead.lengthSq() < 1e-6) return; ahead.normalize();
      const tip = up.dot(ahead) - 0.05; if (tip <= 0) return;
      spin(a.BONES.Neck, Q().setFromUnitVectors(up, up.clone().addScaledVector(ahead, -0.85 * tip).normalize()));
    }
const PART = { head: ['Head', 0.04, 0.10], chest: ['Spine1', 0.05, 0.13], leg: ['LeftLeg', 0.02, 0.06], top: ['Head', 0.2, 0.02], guard: ['LeftForeArm', 0.02, 0.06] };
function where(h) { const to = h.by === 'A' ? B_ : A_, by = h.by === 'A' ? A_ : B_, [bone, up, out] = PART[h.part], p = to.BONES[bone].getWorldPosition(V()); p.y += up; p.x += out * Math.sign(by.HIP.x - to.HIP.x || -1); return p; }
const touch = (h) => h.spot ? where(h).sub(h.was).multiplyScalar(0.5).add(h.spot) : where(h);      // 打中的點（contact.js 量的）：火花在手腳碰到的地方，跟著身體走一半
const spin = (bone, q) => { const pq = bone.parent.getWorldQuaternion(Q()); bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); bone.updateMatrixWorld(true); };      // 世界座標轉 q
const CHAIN = { LeftHand: ['LeftArm', 'LeftForeArm', 0.07], RightHand: ['RightArm', 'RightForeArm', 0.07], LeftFoot: ['LeftUpLeg', 'LeftLeg', 0.07], RightFoot: ['RightUpLeg', 'RightLeg', 0.07] };
function reach(a, h, w) {                                       // 兩段骨頭的 IK：出招那一刻手腳伸到打中的地方
  const [un, ln, tip] = CHAIN[h.limb], U = a.BONES[un], Lo = a.BONES[ln], E = a.BONES[h.limb], goal = where(h); if (h.part === 'top') goal.y += 0.06; if (h.part === 'head') { const H = V().set(0, 0.07, 0).applyQuaternion((h.by === 'A' ? B_ : A_).BONES.Head.getWorldQuaternion(Q()).multiply((h.by === 'A' ? B_ : A_).WINV.Head)).add((h.by === 'A' ? B_ : A_).BONES.Head.getWorldPosition(V())), d = U.getWorldPosition(V()).sub(H).setLength(0.1); goal.copy(H).add(d); }
  const A = U.getWorldPosition(V()), B = Lo.getWorldPosition(V()), C = E.getWorldPosition(V()); goal.sub(A); goal.setLength(Math.max(0.1, goal.length() - tip)).add(A); goal.lerpVectors(C, goal, w);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.02, A.distanceTo(goal)));
  const ang = (x, y, z) => Math.acos(Math.max(-1, Math.min(1, (x * x + y * y - z * z) / (2 * x * y)))), was = ang(l1, l2, A.distanceTo(C)), now = ang(l1, l2, d), ax = V().crossVectors(B.clone().sub(A), C.clone().sub(B));
  if (ax.lengthSq() < 1e-8) ax.set(0, 0, 1).applyQuaternion(Lo.getWorldQuaternion(Q())); ax.normalize(); spin(Lo, Q().setFromAxisAngle(ax, was - now));
  const c2 = E.getWorldPosition(V()).sub(A).normalize(); spin(U, Q().setFromUnitVectors(c2, goal.sub(A).normalize())); }
function mood(a, t) {                                           // 打的時候板著臉；挨打閉眼張嘴；贏了才笑
  if (!a.face) return; const by = a === A_ ? 'B' : 'A'; let p = 0; for (const h of HITS) { const d = t - h.t; if (h.by === by && !h.block && d >= -0.02 && d < 0.5) p = Math.max(p, Math.min(1, (d + 0.02) / 0.05) * Math.min(1, (0.5 - d) / 0.25)); }
  if (a === B_ && t > KO) p = Math.max(p, Math.min(1, (t - KO) / 0.05) * (t > KO + 2 ? 0.95 : 1)); a.face.pain.value = p; a.face.stern.value = a === A_ && t > 50 ? 0 : 1; }
const SWAY = { head: [['Neck', 9], ['Spine2', 3]], chest: [['Spine1', 5], ['Neck', -5]], leg: [['Spine', 3]], guard: [['Spine2', 2.5]], top: [['Neck', 7]] };
function recoil(t) { for (const h of HITS) { const d = t - h.t; if (d < 0 || d > 0.7) continue; const v = h.by === 'A' ? B_ : A_, k = Math.min(1.6, h.size) * Math.exp(-6 * d) * Math.sin(19 * d) * (h.by === 'A' ? -1 : 1); for (const [n, g] of SWAY[h.part]) spin(v.BONES[n], q2.setFromAxisAngle(v1.set(0, 0, 1), THREE.MathUtils.degToRad(g * k)).clone()); } }      // 挨打之後身體再晃一下才停
let tremble = 0;                                                // 停格的時候，挨打的人抖
function strike(t) { for (const a of [A_, B_]) { const by = a === A_ ? 'A' : 'B', h = HITS.filter((x) => x.by === by && x.limb && t > x.t - 0.08 && t < x.t + 0.12).sort((x, y) => Math.abs(x.t - t) - Math.abs(y.t - t))[0]; if (h) { const u = t < h.t ? (t - h.t + 0.08) / 0.08 : Math.min(1, 1 - (t - h.t - 0.06) / 0.06); reach(a, h, u * u * (3 - 2 * u)); } } }
    // Lantern back light and moonlight that follow the two; a flash at each hit.
    const key = venue?.key;
const rimL = new THREE.PointLight(0xff8a44, 26, 6, 1.6), rimR = new THREE.PointLight(0x6a96ff, 26, 6, 1.6), flash = new THREE.PointLight(0xffd080, 0, 3, 1.5); world.add(rimL, rimR, flash);      // 燈籠的逆光、月光，跟著兩個人；打中時亮一下
    function fight(t) {
      applyAt(A_, t); applyAt(B_, t);
      strike(t); recoil(t);
      if (tremble) { const v = tremble > 0 ? B_ : A_; v.rig.stage.position.x += Math.sin(t * 9000) * Math.abs(tremble); v.rig.stage.updateMatrixWorld(true); }
      const m = (A_.HIP.x + B_.HIP.x) / 2; rimL.position.set(m - 1.6, 2.1, -1.5); rimR.position.set(m + 1.8, 2.2, -1.3);
      if (key) { key.position.set(m - 3, 7, 6); key.target.position.set(m, 0, 0); key.target.updateMatrixWorld(); }
    }
    // Effects: sparks, dust, the shock ring and air streak, sweat drops, her aura before the super move.
const spark = tex(256, 256, (g) => { g.translate(128, 128); const r = rnd(5); for (let i = 0; i < 34; i++) { const l = 40 + 84 * r(), w = 1.5 + 2.5 * r(); g.rotate(0.6 + r()); g.fillStyle = i % 2 ? 'rgba(255,240,210,0.9)' : 'rgba(255,150,50,0.9)'; g.beginPath(); g.moveTo(18, -w); g.lineTo(l, 0); g.lineTo(18, w); g.fill(); } const k = g.createRadialGradient(0, 0, 0, 0, 0, 46); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.4, 'rgba(255,200,110,0.6)'); k.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = k; g.fillRect(-64, -64, 128, 128); });
const puff = tex(128, 128, (g) => { const r = rnd(8); for (let i = 0; i < 26; i++) { const x = 64 + 34 * (r() - .5) * 2 * r(), y = 64 + 34 * (r() - .5) * 2 * r(), k = g.createRadialGradient(x, y, 0, x, y, 24); k.addColorStop(0, 'rgba(235,225,215,0.13)'); k.addColorStop(1, 'rgba(235,225,215,0)'); g.fillStyle = k; g.fillRect(x - 24, y - 24, 48, 48); } });
const soft = tex(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.35, 'rgba(140,210,255,0.85)'); k.addColorStop(1, 'rgba(40,110,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); });
const sprite = (map) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; world.add(s); return s; };
const sparks = Array.from({ length: 6 }, () => sprite(spark)), puffs = Array.from({ length: 8 }, () => { const s = sprite(puff); s.material.blending = THREE.NormalBlending; s.material.depthTest = true; return s; });
const ringTex = tex(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 34, 64, 64, 63); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(0.75, 'rgba(255,240,215,0.9)'); k.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }), airTex = tex(256, 128, (g) => { const r = rnd(21); g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const y = 20 + 88 * r(), x = 10 + 120 * r(), l = 50 + 70 * r(), k = g.createLinearGradient(x, 0, x + l, 0); k.addColorStop(0, 'rgba(255,250,240,0)'); k.addColorStop(0.7, 'rgba(255,250,240,0.35)'); k.addColorStop(1, 'rgba(255,250,240,0)'); g.strokeStyle = k; g.lineWidth = 1 + 3.5 * r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + (y - 64) * 0.15, x + l, y + (y - 64) * 0.4); g.stroke(); } });
const shock = sprite(ringTex), streak = sprite(airTex); const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(66 * 3), 3)); const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0xffd8a0, size: 0.018, transparent: true, opacity: 0.85, depthWrite: false })); drops.frustumCulled = false; world.add(drops);      // 打重時：一圈震波、往後的氣流、飛出去的汗珠
const aura = sprite(soft); aura.material.depthTest = true;
function effects(t) {
  const on = HITS.filter((h) => t >= h.t && t < h.t + 0.16).slice(-6); flash.intensity = 0;
  sparks.forEach((s, i) => { const h = on[i]; s.visible = !!h; if (!h) return; const u = (t - h.t) / 0.16, r = rnd(Math.round(h.t * 1000)); s.position.copy(touch(h)); s.position.z += 0.06; s.scale.setScalar(h.size * (0.22 + 0.4 * u)); s.material.opacity = 1 - u * u; s.material.rotation = r() * 6; flash.position.copy(s.position); flash.position.z += 0.45; flash.intensity = 0.18 * h.size * (1 - u); });
  for (const h of on) if (!h.p) h.p = touch(h);
  const beat = HITS.filter((h) => h.size >= 1.1 && t >= h.t && t < h.t + 0.3).slice(-1)[0]; shock.visible = streak.visible = !!beat; if (beat) { const u = (t - beat.t) / 0.3, dir = beat.by === 'A' ? 1 : -1; shock.position.copy(touch(beat)); shock.position.z += 0.05; shock.scale.setScalar(beat.size * (0.15 + 0.75 * Math.sqrt(u))); shock.material.opacity = 0.22 * (1 - u) ** 2; streak.position.copy(shock.position); streak.position.x += dir * 0.35 * Math.sqrt(u); streak.scale.set(dir * beat.size * (0.5 + 0.5 * u), beat.size * 0.5, 1); streak.material.opacity = 0.65 * (1 - u); }
  { const pa = dropGeo.attributes.position, hs = HITS.filter((h) => h.size > 0.95 && t >= h.t && t < h.t + 0.55).slice(-3); let k = 0; for (const h of hs) { h.p ||= touch(h); const d = t - h.t, r = rnd(Math.round(h.t * 977)), dir = h.by === 'A' ? 1 : -1; for (let i = 0; i < 22; i++, k++) { const vx = dir * (0.6 + 2.2 * r()), vy = 0.2 + 2.2 * r(), vz = (r() - 0.3) * 1.6; pa.setXYZ(k, h.p.x + vx * d, Math.max(0.01, h.p.y + vy * d - 4.9 * d * d), h.p.z + vz * d); } } for (; k < pa.count; k++) pa.setXYZ(k, 0, -9, 0); pa.needsUpdate = true; }
  const dust = [...HITS.filter((h) => h.size > 1.1).map((h) => [h.t, h.p || touch(h), h.size * 0.42]), ...FALLS.map(([a, x]) => [a, new THREE.Vector3(x, 0.15, 0.1), 1.3])].filter(([a]) => t >= a && t < a + 0.7).slice(-8);      // 打重的地方、倒地的地方揚起灰
  puffs.forEach((s, i) => { const d = dust[i]; s.visible = !!d; if (!d) return; const u = (t - d[0]) / 0.7; s.position.copy(d[1]); s.position.y += 0.12 * u; s.scale.setScalar(d[2] * (0.6 + 1.1 * Math.sqrt(u))); s.material.opacity = 0.4 * (1 - u); s.material.rotation = i + u * 0.5; });
  const sup = t > 38.4 && t < 40.5; aura.visible = sup; if (sup) { aura.position.set(A_.HIP.x, 1.1, -0.9); aura.scale.setScalar(2.6 + 0.3 * Math.sin(t * 25)); aura.material.opacity = Math.min(0.75, (t - 38.4) * 1.2); }
  let sh = 0; for (const h of HITS) { const d = t - h.t; if (d >= 0 && d < 0.2) sh += h.size * 0.012 * (1 - d / 0.2); }
  return Math.min(0.05, sh);
}
    // Camera (the demo's shots; the duel camera circles the two, both in frame head to foot).
const SHOTS = [
  [0, (s) => ({ pos: [-4.5 + s * 1.2, 3.4 - s * 0.8, 9.5 - s * 1.2], look: [0, 1.5, -1], fov: 34 })],
  [1.5, (s) => ({ pos: [A_.HEAD.x + 0.5 - 0.1 * s, A_.HEAD.y, A_.HEAD.z + 2.3], look: [A_.HEAD.x, A_.HEAD.y - 0.08, 0], fov: 24 })],
  [2.35, (s) => ({ pos: [B_.HEAD.x - 0.7 + 0.1 * s, B_.HEAD.y - 0.1, 2.2], look: [B_.HEAD.x, B_.HEAD.y - 0.1, 0], fov: 25 })],
  [3.1, null],
  [17.02, (s) => ({ pos: [A_.HIP.x - 0.75 + 0.2 * s, 0.5, 2.7], look: [(A_.HIP.x + B_.HIP.x) / 2 + 0.1, 1.0, 0], fov: 40 })],
  [17.9, null],
  [34.95, (s) => ({ pos: [A_.HIP.x - 0.5, 0.45, 3.0], look: [(A_.HIP.x + B_.HIP.x) / 2, 1.55, 0], fov: 52 })],
  [35.75, null],
  [38.5, (s) => ({ pos: [A_.HEAD.x + 1.2, A_.HEAD.y - 0.05, A_.HEAD.z + 1.9 - 0.25 * s], look: [A_.HEAD.x + 0.05, A_.HEAD.y - 0.12, A_.HEAD.z], fov: 24 })],
  [40.25, null],
  [KO - 0.45, (s) => ({ pos: [B_.HIP.x + 1.25 - 0.1 * s, 0.75, 1.75], look: [(A_.HIP.x + B_.HIP.x) / 2 - 0.1, 1.2, 0], fov: 44 })],
  [KO + 0.95, (s) => ({ pos: [A_.HIP.x - 1.5 + 0.12 * s, 0.42, 1.9], look: [A_.HIP.x + 1.1, 0.8 + 0.4 * Math.min(1, Math.max(0, (s - 1.3) / 1)), 0], fov: 46 + 6 * Math.min(1, Math.max(0, (s - 1.3) / 1)) })],
  [49.6, (s) => ({ pos: [A_.HEAD.x + 0.35, 1.2, 3.9 - 0.22 * s], look: [A_.HEAD.x, 1.32, 0], fov: 32 })],
  [55.3, (s) => ({ pos: [A_.HEAD.x + 0.25, A_.HEAD.y - 0.05, A_.HEAD.z + 2.5 - 0.1 * s], look: [A_.HEAD.x, A_.HEAD.y - 0.15, A_.HEAD.z], fov: 26 })],
  [58.4, (s) => ({ pos: [A_.HIP.x - 1 - s * 0.5, 1.6 + s * 0.6, 5 + s * 1.2], look: [A_.HIP.x, 1.2, 0], fov: 32 })],
];
    let upright = false;
    function cameraAt(t, shake) {
      let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1][0]) i++;
      const xa = calm(KEYS, t), xb = calm(FOEKEYS, t), mid = (xa + xb) / 2, wide = Math.abs(xb - xa), high = Math.max(0, Math.max(A_.HIP.y, B_.HIP.y) - 1.1), di = Math.max(0, DUEL.findLastIndex((d) => t >= d[0])), [d0, ta, tb, hi, zoom] = DUEL[di], turn = ta + (tb - ta) * Math.min(1, (t - d0) / ((DUEL[di + 1]?.[0] ?? 46) - d0)), far = 3.95 * zoom + 0.6 * Math.max(0, wide - 1) + 2.0 * high;
      const c = SHOTS[i][1] ? SHOTS[i][1](t - SHOTS[i][0]) : { pos: [mid + far * Math.sin(turn), hi + 0.3 * high, far * Math.cos(turn)], look: [mid, 0.93 + 0.8 * high, 0], fov: 33 };
      const hand = (k, a) => a * (Math.sin(t * 1.7 + k) + 0.6 * Math.sin(t * 3.1 + 2.3 * k)); c.pos[0] += hand(0, .022); c.pos[1] += hand(2, .014); c.look = [c.look[0] + hand(4, .012), c.look[1] + hand(6, .01), c.look[2]];
      const r = rnd(Math.round(t * 60) + 9); c.pos = [c.pos[0] + shake * (r() - 0.5) * 2, c.pos[1] + shake * (r() - 0.5) * 2, c.pos[2]];
      const punch = HITS.reduce((m, h) => t >= h.t && t < h.t + 0.35 && h.size > 1.2 ? Math.max(m, h.size * (1 - (t - h.t) / 0.35) ** 2) : m, 0); c.fov -= 1.6 * punch;
      // Upright screens: the opening crane looks at the two, not past them.
      if (upright && i === 0) c.look = [mid, 1.2, 0];
      return { ...c, wide: !SHOTS[i][1] };
    }
    const pop = (t, a, d) => t >= a && t < a + d;
    return {
      frame(sec, aspect) {
        const t = timeline(Math.min(sec, SECONDS - 1e-3)), s = warp(t), stop = STOPS.find(([a, d]) => t > a && t < a + d);
        tremble = stop ? (stop[3].by === 'A' ? 1 : -1) * 0.012 * stop[3].size * (1 - (t - stop[0]) / stop[1]) : 0;
        fight(s); const shake = effects(s);
        upright = aspect < 1; const c = cameraAt(t, shake);
        let fov = c.fov;
        // Upright screens: as much of the street across as the demo's 16:9 (a wider lens, capped).
        if (aspect < 1) { const h = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 16 / 9); fov = Math.min(80, 2 * Math.atan(Math.tan(h / 2) * (c.wide ? .7 : .55) / aspect) * 180 / Math.PI); }
        // The demo's overlay as words: health, rounds, combos, moves, K.O., the win.
        let caption = '', banner = '';
        if (t > 3.0 && t < 50.2) banner = `${HERO} ${Math.round(hpA(t))}　${Math.max(0, 99 - Math.floor(Math.max(0, sec - 1.2)))}　${Math.round(hp(t))} ${FOE}`;
        if (pop(t, 3.1, .75)) caption = 'ROUND 1'; if (pop(t, 3.95, .8)) caption = 'FIGHT!';
        for (const by of ['A', 'B']) { const [n] = combo(t, by); if (n >= 2 && t < KO) caption = `${n} HIT COMBO!`; }
        for (const [a, name, d] of CALLS) if (pop(t, a, d)) caption = name;
        if (t > KO + 1.5 && t < KO + 3.6) caption = 'K.O.';
        if (t > 51.2 && t < 55.2) caption = `${HERO} WINS`;
        return {
          camera: { pos: [c.pos[0] + ox, c.pos[1], c.pos[2] + oz], look: [c.look[0] + ox, c.look[1], c.look[2] + oz], fov },
          caption, banner, venue: { t },
        };
      },
      probe: () => ({ foe: B_.HEAD.clone() }),
      dispose() {
        undress(); world.remove(stageB, rimL, rimR, flash, drops, ...sparks, ...puffs, shock, streak, aura);
        for (const t of [spark, puff, soft, ringTex, airTex]) t.dispose();
        for (const s of [...sparks, ...puffs, shock, streak, aura]) s.material.dispose();
        dropGeo.dispose(); drops.material.dispose();
        if (venue?.group) venue.group.position.set(-ox, 0, -oz);
        rig.setOffset(ox, oz);
        if (mat) mat.visible = matShown;
      },
    };
  },
};
