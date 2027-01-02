// 健身房's show: she uses the gym's own equipment (the person, issue 207: 「表演就是要有特色、這裡的特色
// 不是瑜伽、可以看看場景裡有什麼設備，使用它，表演之後再瑜伽沒問題」). Pull-ups on the bar of the
// rack by the back wall, kettlebell swings on the deck, jumps onto the wooden box by the left wall,
// medicine-ball slams, and a flex to the camera; the yoga lesson follows on the mat. Where each
// thing stands is show-kit/gym-spots.js (the show's coordinates are the gym's: the mat is the origin).
// Poses turn each bone about the room's axes in a T-pose, as the other shows (show-rig.js).
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// The bar and the box are the gym's own (show-kit/gym-spots.js): never a copy of their numbers here (issue 906).
import { fingers, holder } from '../show-kit/hands.js?v=0.21.40';
import { BAR, BOX } from '../show-kit/gym-spots.js?v=0.21.40';
import { keyPosesOf } from '../show-kit/key-poses.js?v=0.21.40';
export { BAR, BOX };
const FRONT = [Math.sin(BOX.turn), Math.cos(BOX.turn)], FROM = [BOX.x + FRONT[0] * 1.05, BOX.z + FRONT[1] * 1.05];
const BOX_YAW = Math.atan2(-FRONT[0], -FRONT[1]) * 180 / Math.PI, OUT = BOX_YAW + 180, BACK = BOX_YAW + 360; // facing the box, away from it, and the box again
const SWING = [0, -.6], SLAM = [0, .3];
// The medicine ball: its radius, where it lands in front of her feet, and when in the throw it leaves her hands (of the move down).
export const BELL = .1; // the kettlebell's radius
const BALL = .16, LAND = .42, RELEASE = .45;

// The kettlebell swing, in degrees: how far each leg goes out, how far her back leans over at the bottom, her thighs forward and her knees
// bent there; and her arms from straight down: behind, at the bottom, and ahead, at the top.
const WIDE = 13, LEAN = 56, THIGH = 26, KNEE = 34, BEHIND = -24, LEVEL = 86;
const POSE = {
  stand: { LeftArm: [[Z, -75]], RightArm: [[Z, 75]] },
  reach: { LeftArm: [[Z, 65]], RightArm: [[Z, -65]], LeftUpLeg: [[X, -25]], RightUpLeg: [[X, -25]], LeftLeg: [[X, 45]], RightLeg: [[X, 45]], Spine: [[X, 8]] },
  // Hanging from the bar, a wide grip, legs together and a little bent.
  hang: { LeftArm: [[Z, 65]], RightArm: [[Z, -65]], LeftUpLeg: [[X, -12]], RightUpLeg: [[X, -12]], LeftLeg: [[X, 30]], RightLeg: [[X, 30]], LeftFoot: [[X, 25]], RightFoot: [[X, 25]] },
  // Chin over the bar: elbows down and forward, the hands before her, so the bar is in front of her chest and her face.
  pull: { LeftArm: [[Z, -30], [Y, -30]], RightArm: [[Z, 30], [Y, 30]], LeftForeArm: [[Z, 85], [X, 28]], RightForeArm: [[Z, -85], [X, 28]], LeftUpLeg: [[X, -25]], RightUpLeg: [[X, -25]], LeftLeg: [[X, 55]], RightLeg: [[X, 55]], LeftFoot: [[X, 25]], RightFoot: [[X, 25]], Neck: [[X, -10]] },
  // Kettlebell: the hinge (from the hips, the back long) and the top, standing tall. Her feet are flat and wider than her hips from the first
  // swing to the last (WIDE), so that her hands and the bell go between her thighs, under her hips, not through
  // them. Her arms go where the handle is (swinging(), issue 2070).
  hinge: { Hips: [[X, LEAN]], Spine: [[X, 6]], Neck: [[X, -34]], LeftUpLeg: [[Z, WIDE], [X, -LEAN - THIGH]], RightUpLeg: [[Z, -WIDE], [X, -LEAN - THIGH]], LeftLeg: [[X, KNEE]], RightLeg: [[X, KNEE]],
           LeftFoot: [[X, THIGH], [Z, -WIDE], [X, -KNEE]], RightFoot: [[X, THIGH], [Z, WIDE], [X, -KNEE]], LeftArm: [[Y, -100], [X, 60]], RightArm: [[Y, 100], [X, 60]] },
  swing: { Spine: [[X, -4]], LeftUpLeg: [[Z, WIDE]], RightUpLeg: [[Z, -WIDE]], LeftFoot: [[Z, -WIDE]], RightFoot: [[Z, WIDE]], LeftArm: [[Y, -100]], RightArm: [[Y, 100]] },
  // Box jumps: loaded, tucked in the air, arms up on the box.
  crouch: { LeftUpLeg: [[X, -48]], RightUpLeg: [[X, -48]], LeftLeg: [[X, 82]], RightLeg: [[X, 82]], Spine: [[X, 16]], LeftArm: [[Z, -62], [X, 25]], RightArm: [[Z, 62], [X, 25]] },
  tuck: { LeftUpLeg: [[X, -85]], RightUpLeg: [[X, -85]], LeftLeg: [[X, 100]], RightLeg: [[X, 100]], Spine: [[X, 10]], LeftArm: [[Y, -85], [X, -30]], RightArm: [[Y, 85], [X, -30]] },
  // Turning round on the box: one knee up, then the other. Down again: a small dip, legs reaching for the floor, a soft
  // landing with the chest up and the arms a little out.
  stepL: { LeftUpLeg: [[X, -32]], LeftLeg: [[X, 52]], LeftArm: [[Z, -62]], RightArm: [[Z, 62]] },
  stepR: { RightUpLeg: [[X, -32]], RightLeg: [[X, 52]], LeftArm: [[Z, -62]], RightArm: [[Z, 62]] },
  dip: { LeftUpLeg: [[X, -32]], RightUpLeg: [[X, -32]], LeftLeg: [[X, 56]], RightLeg: [[X, 56]], Spine: [[X, 12]], LeftArm: [[Z, -55]], RightArm: [[Z, 55]] },
  drop: { LeftUpLeg: [[X, -20]], RightUpLeg: [[X, -20]], LeftLeg: [[X, 30]], RightLeg: [[X, 30]], Spine: [[X, 6]], LeftArm: [[Z, -30]], RightArm: [[Z, 30]], LeftFoot: [[X, 18]], RightFoot: [[X, 18]] },
  land: { LeftUpLeg: [[X, -42]], RightUpLeg: [[X, -42]], LeftLeg: [[X, 72]], RightLeg: [[X, 72]], Spine: [[X, 14]], Neck: [[X, -8]], LeftArm: [[Z, -45]], RightArm: [[Z, 45]] },
  victory: { LeftArm: [[Z, 60]], RightArm: [[Z, -60]], Neck: [[X, -8]] },
  // Medicine ball: overhead (the ball between her hands), and the slam to the floor in front of her feet.
  over: { Spine: [[X, -6]], LeftArm: [[Y, -90], [X, -80]], RightArm: [[Y, 90], [X, -80]] },
  slam: { LeftUpLeg: [[X, -60]], RightUpLeg: [[X, -60]], LeftLeg: [[X, 80]], RightLeg: [[X, 80]], Spine: [[X, 35]], Spine1: [[X, 15]], Neck: [[X, -25]], LeftArm: [[Y, -90], [X, 20]], RightArm: [[Y, 90], [X, 20]] },
  // Down to the ball on the floor to pick it up (issue 1338: 「球怎麼拿」): a deep squat, the back long, the arms down to it.
  scoop: { LeftUpLeg: [[X, -95]], RightUpLeg: [[X, -95]], LeftLeg: [[X, 120]], RightLeg: [[X, 120]], LeftFoot: [[X, -15]], RightFoot: [[X, -15]], Spine: [[X, 55]], Spine1: [[X, 15]], Neck: [[X, -35]], LeftArm: [[Y, -90], [X, 55]], RightArm: [[Y, 90], [X, 55]] },
  flex: { LeftArm: [[Z, 8]], RightArm: [[Z, -8]], LeftForeArm: [[Z, 105]], RightForeArm: [[Z, -105]], Spine: [[X, -3]] },
};
// What she holds is in closed hands (issue 910).
for (const [name, how] of [['hang', 'bar'], ['pull', 'bar'], ['hinge', 'bar'], ['swing', 'bar'], ['flex', 'fist']]) Object.assign(POSE[name], fingers(how));
// Raising the arm over 45° is shared with the collarbone, as in the yoga show (「手臂舉直，肩膀有凹洞」).
for (const p of Object.values(POSE)) for (const [side, up] of [['Left', 1], ['Right', -1]]) {
  const t = p[side + 'Arm'];
  if (!t || t.length !== 1 || t[0][0] !== Z || p[side + 'Shoulder']) continue;
  const a = up * t[0][1], share = Math.min(30, Math.max(0, (a - 45) * 0.75));
  if (share > 0) { p[side + 'Shoulder'] = [[Z, up * share]]; p[side + 'Arm'] = [[Z, up * (a - share)]]; }
}

// [seconds, pose, where: 'bar' hangs from the bar, a number stands on a floor that high; x, z, yaw; fly: in the air].
const k = (t, pose, on, [x, z], yaw = 0, fly = false) => Object.freeze({ t, pose, on, x, z, yaw, fly });
const UNDER = [BAR.x, BAR.z];
const KEYS = Object.freeze([
  k(0, 'stand', 0, UNDER), k(.7, 'reach', 0, UNDER), k(1.05, 'hang', 'bar', UNDER), k(1.6, 'hang', 'bar', UNDER),
  k(2.4, 'pull', 'bar', UNDER), k(3.2, 'hang', 'bar', UNDER), k(4, 'pull', 'bar', UNDER), k(4.8, 'hang', 'bar', UNDER), k(5.6, 'pull', 'bar', UNDER), k(6.3, 'pull', 'bar', UNDER), k(7, 'hang', 'bar', UNDER),
  k(7.35, 'reach', 0, UNDER), k(8.2, 'stand', 0, UNDER),
  k(8.5, 'hinge', 0, SWING), k(9.3, 'swing', 0, SWING), k(10.05, 'hinge', 0, SWING), k(10.8, 'swing', 0, SWING), k(11.55, 'hinge', 0, SWING), k(12.3, 'swing', 0, SWING),
  k(13.05, 'hinge', 0, SWING), k(13.8, 'swing', 0, SWING), k(14.55, 'hinge', 0, SWING), k(15.2, 'swing', 0, SWING),
  k(15.5, 'stand', 0, FROM, BOX_YAW), k(16.1, 'crouch', 0, FROM, BOX_YAW), k(16.45, 'tuck', 0, [(FROM[0] + BOX.x) / 2, (FROM[1] + BOX.z) / 2], BOX_YAW, true), k(16.8, 'crouch', BOX.top, [BOX.x, BOX.z], BOX_YAW, true),
  k(17.3, 'victory', BOX.top, [BOX.x, BOX.z], BOX_YAW), k(17.6, 'stand', BOX.top, [BOX.x, BOX.z], BOX_YAW),
  // Nobody leaps off a box backwards (issue 704: 「人會正面下來，不會原姿勢」): she turns round on it, comes down facing
  // forward, stands up, and turns back to it for the second jump. The yaw goes on round, never back.
  k(17.82, 'stepL', BOX.top, [BOX.x, BOX.z], BOX_YAW + 55), k(18.02, 'stand', BOX.top, [BOX.x, BOX.z], BOX_YAW + 95), k(18.22, 'stepR', BOX.top, [BOX.x, BOX.z], BOX_YAW + 145), k(18.42, 'stand', BOX.top, [BOX.x, BOX.z], OUT),
  k(18.6, 'dip', BOX.top, [BOX.x, BOX.z], OUT), k(18.82, 'drop', 0, [(FROM[0] + BOX.x) / 2, (FROM[1] + BOX.z) / 2], OUT, true), k(19, 'land', 0, FROM, OUT, true), k(19.3, 'stand', 0, FROM, OUT),
  k(19.45, 'stepL', 0, FROM, OUT + 55), k(19.6, 'stand', 0, FROM, OUT + 95), k(19.75, 'stepR', 0, FROM, OUT + 145), k(19.9, 'stand', 0, FROM, BACK), k(20.1, 'crouch', 0, FROM, BACK),
  k(20.45, 'tuck', 0, [(FROM[0] + BOX.x) / 2, (FROM[1] + BOX.z) / 2], BACK, true), k(20.8, 'crouch', BOX.top, [BOX.x, BOX.z], BACK, true), k(21.5, 'victory', BOX.top, [BOX.x, BOX.z], BACK), k(22.3, 'victory', BOX.top, [BOX.x, BOX.z], BACK),
  k(22.5, 'over', 0, SLAM), k(23.1, 'over', 0, SLAM), k(23.4, 'slam', 0, SLAM), k(23.9, 'scoop', 0, SLAM), k(24.5, 'over', 0, SLAM), k(24.8, 'over', 0, SLAM), k(25.1, 'slam', 0, SLAM), k(25.6, 'scoop', 0, SLAM),
  k(26.2, 'over', 0, SLAM), k(26.5, 'over', 0, SLAM), k(26.8, 'slam', 0, SLAM), k(27.3, 'slam', 0, SLAM), k(27.75, 'stand', 0, SLAM), k(28.4, 'flex', 0, SLAM), k(30, 'flex', 0, SLAM),
]);
export const SECONDS = 30;
// The parts, each with its own camera (a cut between them), caption and the line said at its start.
export const PARTS = Object.freeze([
  { from: 0, caption: '引體向上', say: '引體向上，三下', cam: { pos: [BAR.x + 1.3, 1.6, BAR.z + 3.5], look: [BAR.x, 1.6, BAR.z - .2] } },
  { from: 8.5, caption: '壺鈴擺盪', say: '壺鈴擺盪，用臀部發力', cam: { pos: [2.5, 1.25, 1.6], look: [0, .9, SWING[1]] } },
  { from: 15.5, caption: '跳箱 90 公分', say: '跳箱，九十公分', cam: { pos: [(FROM[0] + BOX.x) / 2 + FRONT[1] * 4.6, 1.8, (FROM[1] + BOX.z) / 2 - FRONT[0] * 4.6], look: [(FROM[0] + BOX.x) / 2, 1.2, (FROM[1] + BOX.z) / 2], follow: true } },
  { from: 22.5, caption: '藥球砸地', say: '藥球，用力砸下去', cam: { pos: [1, 1.3, SLAM[1] + 3.6], look: [0, .95, SLAM[1]] } },
  { from: 27.75, caption: '練完了，接下來做瑜伽', say: '練完了，接下來做瑜伽放鬆', cam: { pos: [.4, 1.35, SLAM[1] + 3], look: [0, 1.1, SLAM[1]] } },
]);
export const partAt = t => PARTS.reduce((p, q) => (t >= q.from ? q : p), PARTS[0]);
export { POSE, KEYS, BALL };

const ease = u => u * u * u * (u * (u * 6 - 15) + 10);
const clamp = u => Math.min(1, Math.max(0, u));

export default {
  id: 'workout', venue: 'gym', name: '健身房器材', seconds: SECONDS,
  get keyPoses() { return keyPosesOf(KEYS, SECONDS); },
  // The soundtrack (issue 218: every show has sound): scripts/show-audio-workout.py, a workout beat, a
  // whistle at each exercise, the bar, the kettlebell, the box and the ball at their KEYS.
  assets: Object.freeze({ audio: 'workout' }),
  says: Object.freeze(PARTS.map(p => [p.from + .2, p.say])),
  async build({ THREE, rig }) {
    const PQ = rig.compile(POSE), world = rig.stage.parent;
    const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), hips = new THREE.Vector3();
    const hand = (side, out) => rig.where(rig.BONES[`${side}HandMiddle1`] ? `${side}HandMiddle1` : `${side}Hand`, out);
    const grip = out => hand('Left', out).add(hand('Right', v)).multiplyScalar(.5);
    // The things she uses that she carries: a kettlebell and a medicine ball (the gym's own stand on
    // their racks by the wall).
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: .55, metalness: .5 });
    const bell = new THREE.Group(), HANDLE = .014, HOLD = .07, HANG = .09 + HOLD, SIDE = .042; bell.name = 'Yoga2Kettlebell';
    bell.add(new THREE.Mesh(new THREE.SphereGeometry(BELL, 24, 16), iron));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(HOLD, HANDLE, 10, 24, Math.PI), iron); handle.position.y = .09; bell.add(handle);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 28, 20), new THREE.MeshStandardMaterial({ color: 0xc8352e, roughness: .8 }));
    const seam = new THREE.Mesh(new THREE.TorusGeometry(.161, .006, 8, 40), new THREE.MeshStandardMaterial({ color: 0x222222 })); ball.add(seam);
    ball.name = 'Yoga2HeldBall';
    for (const o of [bell, ball]) { o.traverse(m => { m.castShadow = true; }); o.visible = false; }
    const things = new THREE.Group(); things.name = 'Yoga2ShowThings' /* as every show's (show-kit/perform.js): what she holds is not in her way */; things.add(bell, ball); world?.add(things);
    // The height for one key's pose standing on its floor (take-offs and landings of the jumps).
    const at = K => rig.stand(PQ, K.pose, K.pose, 0, K.x, K.z, K.yaw) + (K.on === 'bar' ? 0 : K.on);
    const FLIGHTS = [];
    for (let i = 1; i < KEYS.length; i++) {
      if (!KEYS[i].fly) continue;
      let j = i; while (j + 1 < KEYS.length && KEYS[j + 1].fly) j++;
      FLIGHTS.push([KEYS[i - 1].t, KEYS[j].t, at(KEYS[i - 1]), at(KEYS[j])]); i = j;
    }
    // On the bar: where her body is in each pose, for its hands to be at the bar's height; between two, it goes evenly.
    const CHIN = .13; // pulled up, she is this much nearer to the bar than her pose's own arms had her
    const hung = {}, toBar = pose => hung[pose] ||= (rig.stand(PQ, pose, pose, 0, 0, 0, 0), grip(a), [BAR.y - a.y, -a.z - rig.offset().z + (pose === 'pull' ? CHIN : 0)]);
    toBar('hang'); toBar('pull');
    // Squatting, her pose's hands are this far from the ball on the floor: she lifts it from there as her body rises.
    const y0 = rig.stand(PQ, 'scoop', 'scoop', 0, SLAM[0], SLAM[1], 0); rig.lift(y0); grip(a);
    const down = new THREE.Vector3(SLAM[0] - rig.offset().x, BALL, SLAM[1] + LAND - rig.offset().z).sub(a);
    // Her hands stay where they took it (issue 910), an overhand grip a little wider than her shoulders.
    const hands = holder({ THREE, rig }), GRIP = .34;
    const onBar = k => { for (const [side, g] of [['Left', 1], ['Right', -1]]) hands.hold(side, { at: v.set(BAR.x + g * GRIP - rig.offset().x, BAR.y, BAR.z - rig.offset().z), along: new THREE.Vector3(-g, 0, 0), palm: new THREE.Vector3(0, -.65, 1), elbow: new THREE.Vector3(g * .55, -1, -.1), r: BAR.r, k }); };

    // The swing: the handle goes round her shoulders at her arms' length, from BEHIND straight down (degrees) to LEVEL; her two hands lie on
    // it side by side, palms on its back, and the bell hangs on from there. By then her shoulders are ahead of her hips,
    // so her hands go between her thighs under her hips, not into them. Her feet stay where they are: it is her hips that go back.
    const both = (n, out) => rig.where(`Left${n}`, out).add(rig.where(`Right${n}`, v)).multiplyScalar(.5);
    rig.stand(PQ, 'swing', 'swing', 0, SWING[0], SWING[1], 0); const FEET = both('Foot', a).z, WAY = new THREE.Vector3();
    const LONG = ['ForeArm', 'Hand', 'HandMiddle1'].reduce((sum, n, i) => sum + rig.where(`Left${n}`, a).distanceTo(rig.where(`Left${['Arm', 'ForeArm', 'Hand'][i]}`, b)), 0), HALF = rig.where('LeftArm', a).distanceTo(rig.where('RightArm', b)) / 2;
    function swinging(key, t) {
      const next = KEYS[KEYS.indexOf(key) + 1], u = ease(clamp((t - key.t) / (next.t - key.t))), high = K => (K.pose === 'hinge' ? 0 : 1), up = high(key) + (high(next) - high(key)) * u;
      rig.stage.position.z += FEET - both('Foot', a).z; rig.lift(0);
      const turn = (BEHIND + (LEVEL - BEHIND) * up) * Math.PI / 180; WAY.set(0, -Math.cos(turn), Math.sin(turn));
      both('Arm', a).addScaledVector(WAY, Math.sqrt((LONG * .985) ** 2 - (HALF - SIDE) ** 2));
      for (const [side, g] of [['Left', 1], ['Right', -1]]) hands.hold(side, { at: a.clone().setX(a.x + g * SIDE), along: new THREE.Vector3(-g, 0, 0), palm: new THREE.Vector3(0, -WAY.z, WAY.y), elbow: new THREE.Vector3(g, -.2, 0), r: HANDLE });
      bell.position.copy(a).addScaledVector(WAY, HANG); bell.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), WAY);
    }

    const toBarOf = (K, other) => toBar(K.on === 'bar' ? K.pose : other.pose);
    function applyAt(t) {
      let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
      const A = KEYS[i], B = KEYS[i + 1], lin = clamp((t - A.t) / Math.max(1e-6, B.t - A.t)), u = ease(lin);
      // A cut to the next station: no gliding across the room.
      const jump = Math.hypot(B.x - A.x, B.z - A.z) > 2;
      const w = jump ? (lin >= 1 ? 1 : 0) : B.fly ? lin : u, mix = key => A[key] + (B[key] - A[key]) * w;
      let y = rig.stand(PQ, A.pose, jump ? A.pose : B.pose, jump ? 0 : u, mix('x'), mix('z'), mix('yaw'));
      const floor = typeof A.on === 'number' && typeof B.on === 'number' ? A.on + (B.on - A.on) * w : typeof A.on === 'number' ? A.on : B.on === 'bar' ? 0 : B.on;
      const f = FLIGHTS.find(F => t >= F[0] && t < F[1]);
      if (f) { const T = f[1] - f[0], s = (t - f[0]) / T; y = Math.max(y + floor, f[2] + (f[3] - f[2]) * s + 4.905 * T * T * s * (1 - s)); }
      else y += floor;
      const hangA = A.on === 'bar', hangB = B.on === 'bar';
      if (hangA || hangB) {
        const [p, q] = [toBarOf(A, B), toBarOf(B, A)], up = p[0] + (q[0] - p[0]) * u, ahead = p[1] + (q[1] - p[1]) * u, h = hangA && hangB ? 1 : hangB ? u : 1 - u;
        y += (up - y) * h; rig.stage.position.z += ahead * h; rig.lift(y); onBar(h);
        return A;
      }
      rig.lift(y);
      return A;
    }

    return {
      frame(s, aspect) {
        const t = Math.min(s, SECONDS - 1e-3), key = applyAt(t), part = partAt(t);
        rig.where('Hips', hips);
        // The kettlebell hangs from her hands along her forearms; the ball sits between her hands,
        // on the floor once it is slammed down and after the last slam.
        bell.visible = t >= 8.5 && t < 15.5;
        if (bell.visible) {
          swinging(key, t);
        }
        ball.visible = t >= 22.5;
        if (ball.visible) {
          // Issue 1338 (「球怎麼拿，怎麼使力」): held, both palms on its sides; thrown down from overhead, it reaches the floor
          // before her hands; she squats down to it and lifts it in both hands. It never moves by itself.
          const next = KEYS[KEYS.indexOf(key) + 1] || key, u = clamp((t - key.t) / Math.max(1e-6, next.t - key.t));
          const land = v.set(SLAM[0] - rig.offset().x, BALL, SLAM[1] + LAND - rig.offset().z).clone();
          grip(a); a.copy(hands.clearOfHead(a, BALL)); let k = 0;
          if (key.t >= 27.3 || key.pose === 'slam' && next.pose !== 'scoop') a.copy(land);
          else if (key.pose === 'slam') { a.copy(land); k = ease(u); }                                  // down to it
          else if (key.pose === 'scoop') { a.addScaledVector(down, 1 - ease(u)); k = 1; }              // lifted as she stands up
          else if (next.pose === 'slam') { const go = clamp((u - RELEASE) / (1 - RELEASE)); a.lerp(land, go * go); k = 1 - go; } // thrown
          else k = 1;                                                                                   // overhead
          // Held, it is where her two hands have it (where an arm is too short, the ball comes with the hands).
          if (k > 0) hands.both({ at: a, r: BALL, k }); /* both palms on its sides (issue 1338) */ if (k === 1) { grip(a); a.y = Math.max(a.y, BALL); }
          ball.position.copy(a); ball.rotation.x = t * 3;
        }
        // Each station its own shot, drifting a little; upright phones a wider lens.
        // The box jump's shot rises with her onto the box.
        const c = part.cam, d = Math.sin(t * .4) * .15, look = c.follow ? [(c.look[0] + hips.x) / 2, Math.max(c.look[1], hips.y + .2), (c.look[2] + hips.z) / 2] : c.look;
        let fov = 40; if (aspect < 1) fov = Math.min(60, fov * 1.35);
        return {
          camera: { pos: [c.pos[0] + d, c.pos[1] + (look[1] - c.look[1]), c.pos[2]], look, fov },
          caption: part.caption, banner: t < 2.5 ? '健身房 · 器材挑戰' : '', venue: { t },
        };
      },
      dispose() { world?.remove(things); for (const o of [bell, ball]) { o.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); } },
    };
  },
};
