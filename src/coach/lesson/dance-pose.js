import * as THREE from 'three';
// 跳舞的身體 (docs/DANCE.md): puts her bones where a dance (coach/roam/dance/) has them at this moment. The lesson's poses turn each joint by
// an angle; a dance says where each foot stands, where her pelvis is over them and which way each part of the trunk looks, and the legs
// come from that: hip, knee and ankle are worked out from the pelvis to the foot. So a foot that stands stays where it stands, whatever
// the hips do above it, for every coach's own legs.
//
// d = { yaw, x, z, y, pelvis: { turn, side, tuck }, chest: { turn, side, fwd, x, z }, head: { turn, side, nod }, shrug: { left, right },
//       feet: { left, right: { x, z, y, face, yaw, pitch } }, arms: { left, right: [[pose, k], …] } }
// Lengths are in leg lengths (hip joint to ankle). x, z (her pelvis, her feet) are places on the floor as she stood when the dance began (her left
// then +x, forward +z), whichever way she has turned since: yaw is that turn, her stage has it (play-motion.js), and a foot that stands does not turn with it.
// A foot at x = ±FOOT_HOME, z = 0 is where it is at rest; face: the way she faced when it was put there; yaw: the way its toes point; pitch + the heel up over
// the ball, − the toes up over the heel. Angles in radians, turn + to her left, side + toward her right (as rig.js lean), fwd / nod + forward; the trunk's and
// the head's are from her own front, not from the part below: the chest stays to the front while the hips turn under it unless the dance says otherwise.
// An arm's pose: { u, f, p } the ways of the upper arm, the forearm and the palm ([out, up, forward], from the chest), or { at, pole, p, d }: the
// wrist is put at a place ([out, up, forward] in arm lengths from between the shoulders, forward from the front of her chest; from: 'hip' or 'head': from there).
export const FOOT_HOME = .12;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const TWIST = 1.6; // how far a palm turns from where the bent elbow has it
const REACH = .992; // of a leg's length: the knee is never locked straight
const BIG = .4, HEAD = [.22, .64, .34], ONE = [1, 1, 1]; // Luna's head, in her arm's lengths: how far to a side, how tall, how far to the front
const CURL = { flat: [0, 0, 0, 0, 0], loose: [.15, .3, .35, .4, .45], fist: [.7, 1, 1, 1, 1], thumb: [-.35, 1, 1, 1, 1], point: [.7, .05, 1, 1, 1], jazz: [-.35, -.08, -.05, -.05, -.08], pom: [.7, .85, .85, .85, .85] };
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

/** tools: rig.js's own (aim, turn, roll, hinge, own…) and her measured skin; made once per model, at rest. Returns pose(d), called with her bones at rest. */
export function createDancePose({ hips, spine, neck, head, arms, legs, aim, turn, roll, hinge, own, setWorld, slimArm, handFrames, intoHead, thickOf, measure, lift: SHOULDER_LIFT, stageAt }) {
  const at = (b, v = V()) => b.getWorldPosition(v), quat = (b, q = new THREE.Quaternion()) => b.getWorldQuaternion(q);
  const fronts = new Map(legs.map((l) => [l, V(0, 0, 1).applyQuaternion(quat(l.upLeg).invert())])); // the thigh's front, in its own frame
  let size = null; // chestFront, waist, palm of the leg's length, measured on her own skin at her first dance
  const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();

  function placeTrunk(d, X, Y, Z, leg, floor) {
    const p = d.pelvis, c = d.chest, way = (turnBy) => { Q.setFromAxisAngle(Y, turnBy); return [X.clone().applyQuaternion(Q), Z.clone().applyQuaternion(Q)]; };
    const [px, pz] = way(p.turn);
    turn(hips, Y, p.turn); turn(hips, pz, p.side); turn(hips, px, p.tuck);
    const now = at(hips); now.addScaledVector(floor.X, d.x * leg).addScaledVector(floor.Z, d.z * leg).addScaledVector(Y, d.y * leg); hips.position.copy(hips.parent.worldToLocal(now)); hips.updateWorldMatrix(false, true);
    // The trunk goes from the pelvis's way to the chest's over its three joints; the ribs slide to a side by two opposite bends.
    const share = spine.length === 3 ? [.4, .33, .27] : spine.map(() => 1 / spine.length); let done = p.turn;
    spine.forEach((bone, i) => {
      const s = share[i], slide = i === 0 ? 1 : i === spine.length - 1 ? -1 : 0; done += (c.turn - p.turn) * s; const [cx, cz] = way(done);
      turn(bone, Y, (c.turn - p.turn) * s); turn(bone, cz, (c.side - p.side) * s - slide * c.x); turn(bone, cx, (c.fwd - p.tuck) * s + slide * c.z);
    });
    if (neck && head) { const h = d.head, [hx, hz] = way(c.turn);
      for (const [bone, s] of [[neck, .4], [head, .6]]) { turn(bone, Y, (h.turn - c.turn) * s); turn(bone, hz, (h.side - c.side) * s); turn(bone, hx, (h.nod - c.fwd) * s); } }
  }

  function placeLegs(d, X, Y, Z, leg, stood, floor) {
    const spots = legs.map((l, i) => {
      const f = d.feet[l.key], s = stood[i], yaw = Q.setFromAxisAngle(Y, f.yaw - d.yaw).clone(), side = X.clone().applyQuaternion(yaw), pitch = Q2.setFromAxisAngle(side, f.pitch).clone();
      const home = s.ball.clone().sub(floor.at).addScaledVector(X, -l.sign * FOOT_HOME * leg).setY(0).applyQuaternion(Q.setFromAxisAngle(Y, f.face - d.yaw)); // her own feet at rest, off the dance's
      const ball = floor.at.clone().add(home).addScaledVector(floor.X, f.x * leg).addScaledVector(floor.Z, f.z * leg).setY(s.ball.y + f.y * leg);
      // Turned over the ball with the heel up, over the heel with the toes up: that point keeps its place.
      const from = f.pitch >= 0 ? s.ball : s.heel, pivot = f.pitch >= 0 ? ball.clone() : ball.clone().add(s.heel.clone().sub(s.ball).applyQuaternion(yaw));
      const ankle = pivot.add(s.ankle.clone().sub(from).applyQuaternion(yaw).applyQuaternion(pitch));
      return { l, s, f, yaw, pitch, ankle, long: at(l.upLeg).distanceTo(at(l.leg)) + at(l.leg).distanceTo(at(l.foot)) };
    });
    // As low as the farther foot needs: a pelvis too high for her legs would lift a foot off its place.
    let down = 0; for (const { l, ankle, long, f } of spots) { if (f.y > .12) continue; const hip = at(l.upLeg), flat = Math.hypot(hip.x - ankle.x, hip.z - ankle.z), most = Math.sqrt(Math.max(.05, (long * REACH) ** 2 - flat * flat)); down = Math.max(down, hip.y - ankle.y - most); }
    if (down > 0) { const now = at(hips); now.y -= down; hips.position.copy(hips.parent.worldToLocal(now)); hips.updateWorldMatrix(false, true); }
    const ahead = Z.clone().applyQuaternion(Q.setFromAxisAngle(Y, d.pelvis.turn));
    for (const { l, s, f, yaw, pitch, ankle } of spots) {
      const hip = at(l.upLeg), thigh = hip.distanceTo(at(l.leg)), shin = at(l.leg).distanceTo(at(l.foot)), way = ankle.clone().sub(hip), far = clamp(way.length(), Math.abs(thigh - shin) + .02, thigh + shin - 1e-4), u = way.normalize();
      // The knee goes where the toes point, and a little where the pelvis does.
      const toes = Z.clone().applyQuaternion(yaw), pole = toes.clone().multiplyScalar(.75).addScaledVector(ahead, .25).addScaledVector(X, l.sign * .08); pole.addScaledVector(u, -pole.dot(u)); if (pole.lengthSq() < 1e-4) pole.copy(ahead).addScaledVector(Y, .3).addScaledVector(u, -u.dot(ahead)); pole.normalize();
      const a = (thigh * thigh - shin * shin + far * far) / (2 * far), h = Math.sqrt(Math.max(0, thigh * thigh - a * a)), knee = hip.clone().addScaledVector(u, a).addScaledVector(pole, h);
      aim(l.upLeg, l.leg, knee.clone().sub(hip).normalize()); roll(l.upLeg, l.leg, fronts.get(l), pole, .8); aim(l.leg, l.foot, ankle.clone().sub(at(l.leg)).normalize());
      setWorld(l.foot, pitch.clone().multiply(yaw).multiply(s.q));
      if (l.toe) { const onFloor = 1 - smooth(f.y, .01, .06), flat = f.pitch > 0 ? onFloor : 0; setWorld(l.toe, Q.identity().slerp(pitch, 1 - flat).clone().multiply(yaw).multiply(s.toeQ)); }
    }
  }

  // One arm: the ways of its two bones and its palm, in the world, from the poses it is between (each over the one before by k).
  function armWays(a, list, frame) {
    const out = V(a.sign, .2, .3).applyQuaternion(frame.chest).normalize();
    const arcBias = V(a.sign * .85, .15, .5).applyQuaternion(frame.chest).normalize();
    const rotAxis = (v, w, prefer = out) => {
      const angle = v.angleTo(w);
      if (angle < 1e-4) return { axis: V(0, 1, 0), angle: 0 };
      const axis = v.clone().cross(w);
      if (angle > 2.95 || axis.lengthSq() < 1e-3) {
        axis.copy(v).cross(prefer);
        if (axis.lengthSq() < 1e-4) axis.copy(v).cross(out);
        if (axis.lengthSq() < 1e-4) axis.set(0, 1, 0);
      }
      return { axis: axis.normalize(), angle };
    };
    const slerpDir = (v, w, k, prefer = out) => {
      const { axis, angle } = rotAxis(v, w, prefer);
      return angle < 1e-4 ? w.clone() : v.clone().applyAxisAngle(axis, angle * k).normalize();
    };
    const blendArm = (u0, f0, p0, h0, u1, f1, p1, h1, kU, kF = kU, kH = kF, arc = true) => {
      const { axis, angle } = rotAxis(u0, u1, out);
      const U = angle < 1e-4 ? u1.clone() : u0.clone().applyAxisAngle(axis, angle * kU).normalize();
      // 3D sculptural arc bow on wide free-space sweeps (zero at endpoints k=0 and k=1, skipped for exact contact poses like claps).
      if (arc && angle > .35 && kU > 0 && kU < 1) {
        const bow = Math.sin(Math.PI * kU) * Math.min(.15, angle * .08);
        const side = arcBias.clone().addScaledVector(U, -arcBias.dot(U));
        if (side.lengthSq() > 1e-4) U.addScaledVector(side.normalize(), bow).normalize();
      }
      // Parallel-transport forearm/palm/fingers along upper-arm swing with staggered overlapping weights (upper -> forearm -> wrist).
      const carry = (v0, v1, k, prefer) => {
        if (angle < 1e-4) return slerpDir(v0, v1, k, prefer);
        const v0At1 = v0.clone().applyAxisAngle(axis, angle).normalize();
        return slerpDir(v0At1, v1, k, prefer).applyAxisAngle(axis, angle * (kU - 1)).normalize();
      };
      const F = carry(f0, f1, kF, u1), P = carry(p0, p1, kH, out), H = carry(h0, h1, kH, u1);
      // Subtle wrist travel drag during mid-swing so hands flow organically into each pose.
      if (arc && kF > 0 && kF < 1) {
        const drag = Math.sin(Math.PI * kF) * .16;
        H.lerp(f0, drag * Math.min(1, f0.angleTo(f1) / 1.4)).normalize();
      }
      return { U, F, P, H };
    };
    if (list && !Array.isArray(list) && list.from && list.to) {
      const A = armWays(a, list.from, frame), B = armWays(a, list.to, frame), k = clamp(list.mix ?? 0, 0, 1);
      const m = blendArm(A.U, A.F, A.P, A.H, B.U, B.F, B.P, B.H, k, k, k, true);
      return { ...m, curl: A.curl.map((v, i) => lerp(v, B.curl[i], k)), one: A.one, two: A.two, face: lerp(A.face, B.face, k) };
    }
    const { arm, forearm, hand, sign } = a, from = at(arm), one = from.distanceTo(at(forearm)), two = at(forearm).distanceTo(at(hand)), long = one + two;
    const inChest = ([o, u, f]) => V(sign * o, u, f).applyQuaternion(frame.chest); let U = null, F = null, P = null, H = null, curl = null;
    let face = 0; for (const [pose, kU, kF = kU, kH = kF] of list) {
      let u, f; const base = pose.from === 'hip' ? frame.hip : pose.from === 'head' ? frame.head : frame.chest;
      if (pose.at) {
        const grown = pose.from === 'head' && size.head ? HEAD.map((x, i) => Math.max(1, size.head[['wide', 'tall', 'ahead'][i]] / long / x)) : ONE; // beside her own head, however big it is for her arms
        const to = frame.points[pose.from || 'chest'].clone().add(V(sign * (pose.at[0] * long * grown[0] + (pose.from === 'hip' ? frame.waist : frame.palm)), pose.at[1] * long * grown[1], pose.at[2] * long * grown[2] + (pose.from ? 0 : frame.front)).applyQuaternion(base));
        const way = to.sub(from), far = clamp(way.length(), Math.abs(one - two) + .02, long * .995); way.normalize(); const pole = inChest(pose.pole || [.6, -.8, -.2]); pole.addScaledVector(way, -pole.dot(way)).normalize();
        const x = (one * one - two * two + far * far) / (2 * far), h = Math.sqrt(Math.max(0, one * one - x * x)); u = way.clone().multiplyScalar(x).addScaledVector(pole, h).normalize(); f = way.multiplyScalar(far).addScaledVector(u, -one).normalize();
      } else { u = inChest(pose.u).normalize(); f = inChest(pose.f).normalize(); }
      const p = inChest(pose.p || [-1, 0, 0]).normalize(), h = pose.d ? inChest(pose.d).normalize() : f.clone(), c = CURL[pose.hand || 'loose'];
      const there = pose.from === 'head' ? 1 : 0; face = U ? lerp(face, there, clamp(kF, 0, 1)) : there;
      if (!U) { U = u; F = f; P = p; H = h; curl = [...c]; continue; }
      ({ U, F, P, H } = blendArm(U, F, P, H, u, f, p, h, kU, kF, kH, !pose.at));
      curl = curl.map((v, i) => lerp(v, c[i], clamp(kH, 0, 1)));
    }
    return { U, F, P, H, curl, one, two, face };
  }
  // Beside her head, not through it: as far out as it takes, the upper arm first and then the forearm from where the elbow is, so that round a wide head the
  // elbow goes out and the hand still goes up. And a hand that is up beside her head is not before her eyes, but for a pose that takes it there (from: 'head').
  function clearHead(a, w, out, chest) {
    if (!intoHead) return; const from = at(a.arm), thick = [thickOf(a.arm), thickOf(a.forearm)], big = size.head.wide / (w.one + w.two) > BIG, most = 1.1;
    const swung = (v, by) => { const angle = v.angleTo(out); return angle < 1e-3 ? v.clone() : v.clone().multiplyScalar(Math.sin(Math.max(0, angle - by)) / Math.sin(angle)).addScaledVector(out, Math.sin(Math.min(angle, by)) / Math.sin(angle)).normalize(); };
    const upper = (u) => { let deep = -1; for (let i = 2; i < 6; i++) deep = Math.max(deep, intoHead(from.clone().addScaledVector(u, w.one * (i + .5) / 6), thick[0][i])); return deep; };
    const lower = (elbow, f) => { let deep = -1; for (let i = 0; i < 8; i++) { const p = elbow.clone().addScaledVector(f, w.two * 1.35 * (i + .5) / 8); deep = Math.max(deep, intoHead(p, thick[1][Math.min(5, i)])); if (big && i > 3) deep = Math.max(deep, intoHead(p, .04, true) * (1 - w.face)); } return deep; };
    // An arm that goes down from her shoulder is under her head: when she leans that way, her cheek or her hair lies on the shoulder, and the hand stays on her hip.
    const up = V(0, 1, 0).applyQuaternion(chest), give = .015 + .3 * smooth(-Math.max(w.U.dot(up), (w.U.dot(up) * w.one + w.F.dot(up) * w.two) / (w.one + w.two)), 0, .4);
    const least = (deep, give) => { if (deep(0) <= give) return 0; let low = 0, high = most; if (deep(high) > give) return high; for (let i = 0; i < 8; i++) { const m = (low + high) / 2; if (deep(m) > give) low = m; else high = m; } return high; };
    const first = least((by) => upper(swung(w.U, by)), give); w.U = swung(w.U, first); const elbow = from.clone().addScaledVector(w.U, w.one), then = least((by) => lower(elbow, swung(w.F, by)), Math.max(give, intoHead(elbow, thick[1][0]) + .02 /* no way of the forearm takes the elbow out */)); w.F = swung(w.F, then); w.H = swung(w.H, then);
  }
  function placeHand(a, w) {
    const { forearm, hand } = a, frame = handFrames.get(hand); if (!frame) return;
    const along = w.F, bend = w.H.clone(), most = .95, angle = bend.angleTo(along); if (angle > most) bend.lerpVectors(along, bend, most / angle).normalize();
    // The palm's turn: the forearm takes the most of it, as a body's does, the wrist the rest.
    const lay = (part) => {
      const q = quat(hand), fingers = frame.length.clone().applyQuaternion(q), straight = new THREE.Quaternion().setFromUnitVectors(fingers, along), palm = frame.palm.clone().applyQuaternion(q).applyQuaternion(straight);
      const want = w.P.clone().addScaledVector(along, -w.P.dot(along)); palm.addScaledVector(along, -palm.dot(along)); if (want.lengthSq() < 1e-3 || palm.lengthSq() < 1e-6) return;
      const weight = smooth(want.length(), .1, .6); want.normalize(); palm.normalize(); let by = Math.atan2(palm.clone().cross(want).dot(along), palm.dot(want)); const far = Math.abs(by); if (far > TWIST) by *= TWIST * (Math.PI - far) / (Math.PI - TWIST) / far; by *= weight; // as far as a forearm turns; from there on less, so that straight behind it changes sides through none
      if (part) turn(forearm, along, by * part); else { const q2 = quat(hand).premultiply(straight).premultiply(new THREE.Quaternion().setFromAxisAngle(along, by)); q2.premultiply(new THREE.Quaternion().setFromUnitVectors(along, bend)); setWorld(hand, q2); }
    };
    lay(.6); lay(0);
    if (!hand.children.some((c) => c.name.includes('Ring'))) return; // a paw has no fingers to close
    const across = frame.length.clone().cross(frame.palm).normalize();
    hand.traverse((b) => { const i = FINGERS.findIndex((n) => b !== hand && b.isBone && b.name.includes(`Hand${n}`)); if (i > 0) turn(b, across.clone().applyQuaternion(quat(hand)), w.curl[i] * 1.35); });
    // The thumb closes over the fingers, or stands away from them (curl below 0).
    const one = hand.children.find((b) => b.name.endsWith('HandThumb1')), chain = []; for (let b = one; b?.isBone; b = b.children.find((c) => c.isBone)) chain.push(b); if (chain.length < 2) return;
    const q = quat(hand), length = frame.length.clone().applyQuaternion(q), palm = frame.palm.clone().applyQuaternion(q), out = at(chain[1]).sub(at(one)); out.addScaledVector(length, -out.dot(length)).addScaledVector(palm, -out.dot(palm)).normalize();
    const k = w.curl[0], shut = Math.max(0, k), wide = Math.max(0, -k) / .35;
    const ways = [[.5, .75, .15], [.45, .45, -.75], [.1, .3, -1]], apart = [[.35, .05, 1], [.3, 0, 1], [.3, 0, 1]];
    for (let i = 0; i + 1 < chain.length; i++) { const [l, p, o] = shut ? ways[i] : apart[i], now = at(chain[i + 1]).sub(at(chain[i])).normalize(), to = length.clone().multiplyScalar(l).addScaledVector(palm, p).addScaledVector(out, o).normalize(); aim(chain[i], chain[i + 1], now.lerp(to, Math.min(1, shut ? shut * 1.3 : wide)).normalize()); }
  }

  return function dance(d) {
    const X = own(V(1, 0, 0)), Y = V(0, 1, 0), Z = own(V(0, 0, 1)), facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), back = facing.clone().invert();
    const stood = legs.map((l) => { const ankle = at(l.foot), ball = l.toe ? at(l.toe) : ankle.clone().addScaledVector(Z, .1), heel = ankle.clone(); const sole = ball.y - .02; heel.y = Math.min(heel.y, sole); heel.addScaledVector(Z, -.05); return { ankle, ball, heel, q: quat(l.foot), toeQ: l.toe ? quat(l.toe) : null }; });
    const leg = legs.reduce((s, l, i) => s + at(l.upLeg).y - stood[i].ankle.y, 0) / legs.length, top = spine[spine.length - 1], restTop = back.clone().multiply(quat(top)), restHead = head && back.clone().multiply(quat(head)), hipQ = back.clone().multiply(quat(hips));
    size ||= measure(back, leg); const { chestFront, waist, palm } = size;
    const turned = Q.setFromAxisAngle(Y, -d.yaw), floor = { X: X.clone().applyQuaternion(turned), Z: Z.clone().applyQuaternion(turned), at: stageAt() };
    placeTrunk(d, X, Y, Z, leg, floor); placeLegs(d, X, Y, Z, leg, stood, floor);
    // The shoulders: up with a raised arm (rig.js), and the dance's own shrug.
    const chest = quat(top).multiply(restTop.clone().invert()), out = (a) => V(a.sign, 0, 0).applyQuaternion(chest), ahead = V(0, 0, 1).applyQuaternion(chest);
    const frame = { chest, hip: quat(hips).multiply(hipQ.clone().invert()), head: head ? quat(head).multiply(restHead.clone().invert()) : chest, leg, front: chestFront * leg, waist: waist * leg, palm: palm * leg };
    frame.points = { chest: at(arms[0].arm).add(at(arms[1].arm)).multiplyScalar(.5), hip: at(hips), head: head ? at(head) : at(top) };
    arms.forEach((a, i) => {
      const list = d.arms[a.key]; let w = armWays(a, list, frame);
      const up = w.U.clone().applyQuaternion(chest.clone().invert()).y, raise = Math.asin(clamp(up, 0, 1)) / (Math.PI / 2); turn(a.collar, ahead, a.sign * (SHOULDER_LIFT * raise + d.shrug[a.key])); w = armWays(a, list, frame);
      clearHead(a, w, out(a), chest); aim(a.arm, a.forearm, w.U); const aimed = a.arm.quaternion.clone(); hinge(a.arm, a.forearm, w.F); aim(a.forearm, a.hand, w.F); placeHand(a, w);
      aimed.invert().multiply(a.arm.quaternion); slimArm(i, raise, aimed);
    });
  };
}
