// 手 (docs/MODULES.md「一件事一套邏輯」, issue 910: 「手掌姿勢」): how her fingers are, and a hand that holds something fixed.
// The pull-ups were done with flat, open hands, and between two poses they slid apart along the bar: the body hung from a
// pose's arms. Here the hand stays on the bar, the fingers close round it, and the arm goes where the hand is.
const Z = [0, 0, 1], Y = [0, 1, 0], SIDES = [['Left', 1], ['Right', -1]], FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
// How far each finger's three joints bend (degrees), flat or a closed fist; and the thumb's turns for her left hand, the
// right one the other way: over the fingers of a fist, or round a bar from the other side (measured on Luna's hand).
export const BENDS = Object.freeze({ open: Object.freeze([8, 8, 8]), fist: Object.freeze([72, 88, 60]) });
const THUMBS = { fist: [[[Y, 13], [Z, 10]], [[Y, 53]], [[Y, 25]]], bar: [[[Y, -22], [Z, -9]], [[Y, 70]], [[Y, 30]]] };
const thumb = (side, g, how) => Object.fromEntries((THUMBS[how] || []).map((turns, i) => [`${side}HandThumb${i + 1}`, turns.map(([axis, deg]) => [axis, g * deg])]));

/** The fingers for a pose table: { ...pose, ...fingers('fist') }. 'open', 'fist', or 'bar': only the thumbs, the fingers are
 *  closed round the thing itself by holder(). */
export function fingers(how = 'open') {
  const out = {};
  for (const [side, g] of SIDES) {
    for (const f of FINGERS) BENDS[how]?.forEach((deg, i) => { out[`${side}Hand${f}${i + 1}`] = [[Z, -g * deg]]; });
    Object.assign(out, thumb(side, g, how));
  }
  return out;
}

const SKIN = .012; // from a knuckle's bone to the skin of the palm (m)
/** A hand on a thing, the pose done first (rig.apply, rig.lift). Its fingers in the pose: fingers('bar').
 *  palm(side) → { at, facing }: the middle of her palm's knuckle line and where the palm faces, for a thing that she carries.
 *  wrap(side, r, k): the fingers close round a bar of that radius lying in her palm.
 *  hold(side, { at, along, palm, elbow, r, k }): at: the point of the bar in her palm; along: the bar's way, towards her thumb;
 *  palm: where the palm faces; elbow: the way the elbow points; r: the bar's radius (the fingers wrap it); k: 0 the pose's own arm … 1 holding.
 *  both({ at, r, k, cup }): both palms on the sides of a round thing whose middle is at `at` (a ball; cup: an egg before her chest).
 *  clearOfHead(at, r): where a thing held up goes, so that it is not in a wide head.
 *  → how far the hand is from it (m; more than nothing only where the arm is too short), or null: no hand to do it with. */
export function holder({ THREE, rig }) {
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), B = rig.BONES;
  const world = (b, out = V()) => b.getWorldPosition(out), clamp = u => Math.min(1, Math.max(-1, u));
  const turn = (b, q) => { const parent = b.parent.getWorldQuaternion(Q()); b.quaternion.copy(parent.invert().multiply(q.clone().multiply(b.getWorldQuaternion(Q())))); b.updateWorldMatrix(false, true); };
  const axes = side => { // the hand's own: its fingers' way, its width towards the thumb, and (in the world) where its palm faces
    const [hand, middle, index, pinky] = ['Hand', 'HandMiddle1', 'HandIndex1', 'HandPinky1'].map(n => B[side + n]); if (!hand || !middle || !index || !pinky) return null;
    const f = middle.position.clone().normalize(), a = index.position.clone().sub(pinky.position); a.addScaledVector(f, -a.dot(f)).normalize();
    return { f, a, p: V().crossVectors(f, a).multiplyScalar(side === 'Left' ? 1 : -1), hand, middle };
  };
  const palm = side => { const own = axes(side); return own && { at: world(own.middle), facing: own.p.clone().applyQuaternion(own.hand.getWorldQuaternion(Q())) }; };
  // Each joint lies on the circle of the bar and the finger's own thickness: so far round it as its bones are long.
  function wrap(side, r, k = 1) {
    const own = axes(side); if (!own) return; const at = own.hand.getWorldQuaternion(Q()), F = own.f.clone().applyQuaternion(at), P = own.p.clone().applyQuaternion(at), R = r + SKIN;
    for (const name of FINGERS) {
      const bones = [1, 2, 3].map(i => B[`${side}Hand${name}${i}`]); if (bones.some(b => !b)) continue;
      const long = [0, 1].map(i => world(bones[i]).distanceTo(world(bones[i + 1]))), half = [...long, long[1] * .8].map(l => Math.asin(Math.min(.95, l / 2 / R)));
      let angle = 0, was = null;
      bones.forEach((b, i) => {
        angle += half[i] + (i ? half[i - 1] : 0); const to = F.clone().multiplyScalar(Math.cos(angle)).addScaledVector(P, Math.sin(angle));
        const now = bones[i + 1] ? world(bones[i + 1]).sub(world(b)).normalize() : was; was = to; const before = b.quaternion.clone();
        turn(b, Q().setFromUnitVectors(now, to)); if (k < 1) { b.quaternion.copy(before.slerp(b.quaternion, k)); b.updateWorldMatrix(false, true); }
      });
    }
  }
  function hold(side, { at, along, palm: faces, elbow, r = .017, k = 1 }) {
    const own = axes(side), [arm, fore, hand] = ['Arm', 'ForeArm', 'Hand'].map(n => B[side + n]), g = side === 'Left' ? 1 : -1;
    if (!arm || !fore || !own || !(k > 0)) return null;
    const { f, a, middle } = own;
    const before = [arm, fore, hand].map(b => b.quaternion.clone());
    // The hand as it must be: its fingers, its width and its palm, at right angles.
    const A = along.clone().normalize(), P = faces.clone().addScaledVector(A, -faces.dot(A)).normalize(), F = V().crossVectors(A, P).multiplyScalar(g);
    const want = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, A, V().crossVectors(F, A))).multiply(Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, a, V().crossVectors(f, a))).invert());
    const knuckle = world(middle).distanceTo(world(hand)), wrist = at.clone().addScaledVector(P, -(r + SKIN)).addScaledVector(F, -knuckle);
    // The arm: shoulder, elbow and wrist in one plane.
    const S = world(arm), l1 = S.distanceTo(world(fore)), l2 = world(fore).distanceTo(world(hand)), way = wrist.clone().sub(S), far = way.length(), d = Math.min(far, (l1 + l2) * .999); way.normalize();
    const out = elbow.clone().addScaledVector(way, -elbow.dot(way)).normalize(), cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
    const E = S.clone().addScaledVector(way, l1 * cos).addScaledVector(out, l1 * Math.sqrt(1 - cos * cos)), W = S.clone().addScaledVector(way, d);
    turn(arm, Q().setFromUnitVectors(world(fore).sub(S).normalize(), E.clone().sub(S).normalize()));
    turn(fore, Q().setFromUnitVectors(world(hand).sub(world(fore)).normalize(), W.clone().sub(world(fore)).normalize()));
    // The palm's turn is shared with the forearm: all of it in the wrist wrings the skin thin.
    const axis = world(hand).sub(world(fore)).normalize(), flat = v => v.addScaledVector(axis, -v.dot(axis)).normalize(), now = flat(a.clone().applyQuaternion(hand.getWorldQuaternion(Q()))), then = flat(A.clone());
    const twist = Math.atan2(V().crossVectors(now, then).dot(axis), now.dot(then)); turn(arm, Q().setFromAxisAngle(world(fore).sub(S).normalize(), twist * .2)); turn(fore, Q().setFromAxisAngle(axis, twist * .5));
    turn(fore, Q().setFromUnitVectors(world(hand).sub(world(fore)).normalize(), axis)); // the arm's own turn moved nothing
    hand.quaternion.copy(hand.parent.getWorldQuaternion(Q()).invert().multiply(want)); hand.updateWorldMatrix(false, true);
    if (k < 1) { [arm, fore, hand].forEach((b, i) => b.quaternion.copy(before[i].slerp(b.quaternion, k))); arm.updateWorldMatrix(false, true); }
    wrap(side, r, k); return Math.max(0, far - d);
  }
  // Both palms on the sides of a round thing: each hand round its middle, the fingers away from her shoulders. cup: a small thing
  // before her chest, her elbows down and her fingers forward and up; over her shoulders the fingers go up as always.
  function both({ at, r, k = 1, cup = false }) {
    const side = world(B.LeftArm).sub(world(B.RightArm)), shoulders = world(B.LeftArm).add(world(B.RightArm)).multiplyScalar(.5); side.normalize();
    const toward = at.clone().sub(shoulders), over = Math.min(1, Math.max(0, (toward.y + .1) / .3)), ahead = V().crossVectors(side, new THREE.Vector3(0, 1, 0)).normalize(); ahead.y = .45;
    toward.addScaledVector(side, -toward.dot(side)).normalize(); if (cup) toward.multiplyScalar(over).addScaledVector(ahead.normalize(), 1 - over).normalize();
    for (const [name, g] of SIDES) {
      const faces = side.clone().multiplyScalar(-g); if (cup) faces.y += .35 * (1 - over);
      hold(name, { at, along: V().crossVectors(faces, toward).multiplyScalar(g), palm: faces, elbow: side.clone().multiplyScalar(cup ? .35 * g : g).add(new THREE.Vector3(0, cup ? -1 : -.4, 0)), r, k });
    }
  }
  // A thing held up where her head is: a coach whose head is wider than the shoulders (阿橘, 大肥魚) has arms too short to hold it over the head,
  // so it is held before the chest. → where it goes; the same place for every other coach.
  function clearOfHead(at, r) {
    if (!B.Head?.userData.round || !B.Spine2) return at; // it comes back to the chest as the pose takes it up past there: no jump
    const side = world(B.LeftArm).sub(world(B.RightArm)).normalize(), chest = world(B.Spine2), up = world(B.Head).sub(chest), long = up.length(); up.normalize();
    const w = THREE.MathUtils.smoothstep(at.clone().sub(chest).dot(up) / long, .2, 1.6);
    return at.clone().lerp(chest.addScaledVector(V().crossVectors(side, up).normalize(), r + .17).addScaledVector(up, -.06), w);
  }
  return { hold, wrap, palm, both, clearOfHead };
}
