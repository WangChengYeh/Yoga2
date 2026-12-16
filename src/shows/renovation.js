// 破屋翻修's show: not a timed performance but the interactive renovation game
// (flow/renovation-game.js owns the choices; flow/level-panel.js draws them in the bottom
// bar). The show player holds it open (interactive: no clock end) until the person finishes
// the choices and taps 去瑜伽墊， or skips.
//
// Stage-play acting (the person, 2026-12-16: 「動作要再豐富很多，每個選擇事件演出要
// 觸動感人，像是舞台劇，肢體表情要誇張」): every choice is an act
// (renovation-game.js RENOVATION_ACTS) choreographed here as keyframes — preparation →
// burst → freeze — on Luna's rig. Her GLB has no morph targets and no face bones
// (checked in the file: one mesh, zero targets, bones stop at Neck/Head), so the
// "facial expression" is acted with head tilt/turn, neck, shoulders, hands near the
// face and the whole body, plus the venue's light/snow/sparkles and the panel's stage
// subtitles. Between acts she idles cold→warm as the house is repaired.
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], L = 'Left', R = 'Right';
const arm = (s, up, fwd, bend, twist = 40) => {
  const g = s === L ? 1 : -1, a = Math.min(60, twist);
  return {
    [s + 'Arm']: [[X, -a], [Z, g * up], [Y, -g * fwd]],
    [s + 'ForeArm']: [[X, -(twist - a) * .6], [Y, -g * bend]],
    [s + 'Hand']: [[X, -(twist - a) * .4]],
  };
};
const leg = (s, fwd, knee, out = 0) => {
  const g = s === L ? 1 : -1;
  return { [s + 'UpLeg']: [[X, -fwd], [Z, g * out]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, Math.max(-35, Math.min(35, fwd - knee))]] };
};
const STAND = { ...leg(L, 2, 3, 1), ...leg(R, 7, 14, 3) };
const WIDE = { ...leg(L, 4, 6, 14), ...leg(R, 4, 6, 14) };
const KNEEL = { ...leg(L, 78, 118, 2), ...leg(R, 30, 128, 4) };
const CROUCH = { ...leg(L, 52, 88, 8), ...leg(R, 52, 88, 8) };
// Head/neck "face": pitch (X+ down), tilt (Z), turn (Y) — exaggerated, readable at distance.
const face = (pitch, tilt = 0, turn = 0) => ({ Neck: [[X, pitch * .55], [Z, tilt * .5], [Y, turn * .5]], Head: [[X, pitch * .45], [Z, tilt * .5], [Y, turn * .5]] });

const POSE = {
  cold: { ...STAND, ...arm(L, -48, 38, 118, 70), ...arm(R, -48, 38, 118, 70), Spine: [[X, 9]], Spine1: [[X, 7]], ...face(18) },
  cool: { ...STAND, ...arm(L, -58, 30, 78, 65), ...arm(R, -58, 30, 78, 65), Spine: [[X, 4]], ...face(7) },
  warm: { ...STAND, ...arm(L, -40, 26, 42, 55), ...arm(R, -40, 26, 42, 55), ...face(0, 5) },
  joy: { ...WIDE, ...arm(L, 78, 14, 24, 40), ...arm(R, 78, 14, 24, 40), Spine: [[X, -5]], ...face(-10, 6) },
  anger: { ...WIDE, ...arm(L, -64, 36, 104, 68), ...arm(R, -18, 6, 10, 38), Spine: [[X, 7]], ...face(10, 0, -14) },
  sad: { ...STAND, ...arm(L, -54, 20, 66, 62), ...arm(R, -54, 20, 60, 62), Spine: [[X, 13]], Spine1: [[X, 9]], ...face(26, 7) },
  surprise: { ...WIDE, ...arm(L, 34, 48, 88, 58), ...arm(R, 34, 48, 88, 58), Spine: [[X, -6]], ...face(-12) },
  armsWide: { ...WIDE, ...arm(L, 42, 30, 12, 46), ...arm(R, 42, 30, 12, 46), Spine: [[X, -7]], Spine1: [[X, -4]], ...face(-16) },
  armsUp: { ...WIDE, ...arm(L, 96, 10, 16, 38), ...arm(R, 96, 10, 16, 38), Spine: [[X, -6]], ...face(-14, 5) },
  kneelPray: { ...KNEEL, ...arm(L, -34, 44, 96, 62), ...arm(R, -34, 44, 96, 62), Spine: [[X, 10]], ...face(20) },
  kneelCry: { ...KNEEL, ...arm(L, -16, 52, 132, 66), ...arm(R, -16, 52, 132, 66), Spine: [[X, 17]], Spine1: [[X, 11]], ...face(34) },
  kneelTreasure: { ...KNEEL, ...arm(L, 8, 58, 70, 55), ...arm(R, 8, 58, 70, 55), Spine: [[X, 12]], ...face(16, 6) },
  chopHigh: { ...WIDE, ...arm(L, 88, 34, 40, 50), ...arm(R, 88, 34, 40, 50), Spine: [[X, -9]], ...face(-8) },
  chopDown: { ...WIDE, ...arm(L, -38, 62, 26, 58), ...arm(R, -38, 62, 26, 58), Spine: [[X, 22]], Spine1: [[X, 10]], ...face(18) },
  warmHands: { ...STAND, ...arm(L, -6, 66, 34, 52), ...arm(R, -6, 66, 34, 52), Spine: [[X, 8]], ...face(10, 8) },
  throwAway: { ...WIDE, ...arm(L, 60, 20, 18, 44), ...arm(R, -52, 30, 90, 64), Spine: [[Y, -16]], ...face(2, 0, 22) },
  recoil: { ...STAND, ...arm(L, 22, 44, 104, 60), ...arm(R, 22, 44, 104, 60), Spine: [[X, -10]], ...face(-14, 0, -10) },
  hugCat: { ...CROUCH, ...arm(L, -30, 52, 108, 64), ...arm(R, -30, 52, 108, 64), Spine: [[X, 13]], ...face(18, 10) },
  bowDeep: { ...STAND, ...arm(L, -58, 18, 30, 58), ...arm(R, -58, 18, 30, 58), Spine: [[X, 34]], Spine1: [[X, 16]], ...face(22) },
  pointAccuse: { ...WIDE, ...arm(L, -64, 36, 104, 68), ...arm(R, 6, 84, 4, 44), Spine: [[Y, 12], [X, 6]], ...face(6, 0, -18) },
  holdSoup: { ...STAND, ...arm(L, -22, 54, 92, 60), ...arm(R, -22, 54, 92, 60), Spine: [[X, 6]], ...face(12, 7) },
  gnaw: { ...STAND, ...arm(L, -30, 46, 128, 64), ...arm(R, -52, 26, 60, 60), Spine: [[X, 9]], ...face(20, -8) },
  eatWary: { ...STAND, ...arm(L, -26, 50, 118, 62), ...arm(R, -44, 30, 74, 60), Spine: [[X, 5]], ...face(8, 0, 16) },
  freezeHug: { ...CROUCH, ...arm(L, -44, 40, 130, 74), ...arm(R, -44, 40, 130, 74), Spine: [[X, 16]], Spine1: [[X, 10]], ...face(28) },
  hammer: { ...WIDE, ...arm(L, -50, 34, 96, 64), ...arm(R, 66, 30, 52, 48), Spine: [[X, 8]], ...face(12) },
  stargaze: { ...STAND, ...arm(L, 18, 36, 40, 50), ...arm(R, 18, 36, 40, 50), Spine: [[X, -9]], ...face(-24, 6) },
  plantKneel: { ...KNEEL, ...arm(L, -18, 56, 52, 56), ...arm(R, -18, 56, 52, 56), Spine: [[X, 15]], ...face(20, 8) },
  fistPump: { ...WIDE, ...arm(L, -58, 28, 88, 64), ...arm(R, 84, 16, 66, 42), Spine: [[X, -4]], ...face(-8, -6) },
  embrace: { ...STAND, ...arm(L, 6, 62, 58, 52), ...arm(R, 6, 62, 58, 52), Spine: [[X, 7]], ...face(10, 12) },
  panicJump: { ...WIDE, ...arm(L, 70, 26, 60, 46), ...arm(R, 70, 26, 60, 46), Spine: [[X, -8]], ...face(-12, 0, 12) },
  yogaStretch: { ...WIDE, ...arm(L, 88, 22, 10, 40), ...arm(R, -52, 24, 40, 56), Spine: [[Z, 13]], ...face(-6, -12) },
  villain: { ...WIDE, ...arm(L, 54, 24, 30, 44), ...arm(R, 54, 24, 30, 44), Spine: [[X, -11]], ...face(-20, 0, 10) },
  faintFall: { ...CROUCH, ...arm(L, -60, 16, 40, 60), ...arm(R, -60, 16, 40, 60), Spine: [[X, 24]], Spine1: [[X, 14]], ...face(30, 12) },
  carryWood: { ...STAND, ...arm(L, -24, 58, 96, 62), ...arm(R, -24, 58, 96, 62), Spine: [[X, 12]], ...face(16) },
  sacrificeHold: { ...STAND, ...arm(L, -18, 52, 84, 60), ...arm(R, -18, 52, 84, 60), Spine: [[X, 8]], ...face(14, 9) },
};

// Keyframes per act: [at (0..1 of the act), pose, lift (m), yaw (deg)] — preparation →
// burst → freeze. The last keyframe holds until the panel reopens.
const ACTS = {
  sunrise: [[0, 'cold', 0, 0], [.3, 'armsWide', 0, -8], [.55, 'armsUp', .06, 0], [1, 'armsWide', 0, 6]],
  sacrifice: [[0, 'sacrificeHold', 0, 0], [.45, 'kneelPray', 0, 0], [1, 'sad', 0, 0]],
  'shiver-carry': [[0, 'cold', 0, -14], [.4, 'carryWood', 0, 10], [.7, 'carryWood', 0, -6], [1, 'freezeHug', 0, 0]],
  'axe-chop': [[0, 'chopHigh', 0, 0], [.28, 'chopDown', 0, 0], [.5, 'chopHigh', 0, 0], [.72, 'chopDown', 0, 0], [1, 'anger', 0, 0]],
  'warm-hands': [[0, 'cold', 0, 0], [.35, 'warmHands', 0, 0], [.65, 'warmHands', .02, 5], [1, 'joy', .04, 0]],
  'burn-drama': [[0, 'throwAway', 0, 0], [.35, 'recoil', 0, 0], [.65, 'warmHands', 0, 0], [1, 'anger', 0, 0]],
  'hug-cat': [[0, 'surprise', 0, 0], [.4, 'hugCat', 0, 0], [.75, 'hugCat', .015, 4], [1, 'joy', .03, 0]],
  revelation: [[0, 'surprise', 0, 0], [.35, 'kneelCry', 0, 0], [.7, 'kneelPray', 0, 0], [1, 'bowDeep', 0, 0]],
  'bow-thanks': [[0, 'surprise', 0, 0], [.45, 'bowDeep', 0, 0], [1, 'joy', .03, 0]],
  'anger-point': [[0, 'anger', 0, 0], [.35, 'pointAccuse', 0, 0], [.65, 'pointAccuse', 0, -6], [1, 'anger', 0, 0]],
  heartbreak: [[0, 'sad', 0, 0], [.4, 'kneelCry', 0, 0], [.75, 'kneelPray', 0, 0], [1, 'sad', 0, 0]],
  'hold-soup': [[0, 'holdSoup', 0, 0], [.4, 'holdSoup', .02, 5], [.7, 'warmHands', 0, 0], [1, 'joy', .04, 0]],
  'gnaw-bread': [[0, 'gnaw', 0, 0], [.35, 'gnaw', 0, -7], [.65, 'gnaw', 0, 7], [1, 'sad', 0, 0]],
  'suspicious-eat': [[0, 'eatWary', 0, 0], [.4, 'eatWary', 0, -12], [.7, 'surprise', .03, 0], [1, 'joy', .03, 0]],
  freeze: [[0, 'cold', 0, 0], [.45, 'freezeHug', 0, 0], [1, 'freezeHug', 0, 0]],
  'hammer-fix': [[0, 'hammer', 0, 0], [.3, 'chopDown', 0, 0], [.55, 'hammer', 0, 0], [.8, 'chopDown', 0, 0], [1, 'fistPump', .04, 0]],
  stargaze: [[0, 'warm', 0, 0], [.45, 'stargaze', 0, -8], [1, 'stargaze', 0, 8]],
  'plant-hope': [[0, 'plantKneel', 0, 0], [.55, 'plantKneel', .015, 0], [1, 'kneelPray', 0, 0]],
  triumph: [[0, 'fistPump', .05, 0], [.4, 'armsUp', .09, 0], [.7, 'fistPump', .05, 0], [1, 'joy', .04, 0]],
  accuse: [[0, 'surprise', 0, 0], [.3, 'pointAccuse', 0, 0], [.6, 'pointAccuse', 0, 8], [1, 'anger', 0, 0]],
  'embrace-hope': [[0, 'surprise', 0, 0], [.45, 'embrace', 0, 0], [1, 'joy', .03, 0]],
  'welcome-arms': [[0, 'armsWide', 0, -12], [.45, 'armsWide', .03, 12], [1, 'joy', .05, 0]],
  'treasure-cry': [[0, 'kneelTreasure', 0, 0], [.4, 'kneelCry', 0, 0], [.75, 'kneelTreasure', .02, 0], [1, 'armsUp', .06, 0]],
  'spider-panic': [[0, 'kneelTreasure', 0, 0], [.3, 'panicJump', .14, 0], [.55, 'panicJump', .1, 14], [.8, 'recoil', 0, 0], [1, 'surprise', 0, 0]],
  'yoga-glow': [[0, 'yogaStretch', 0, 0], [.45, 'yogaStretch', .02, -6], [.75, 'armsWide', 0, 0], [1, 'joy', .04, 0]],
  'villain-laugh': [[0, 'anger', 0, 0], [.4, 'villain', .03, -8], [.7, 'villain', .03, 8], [1, 'armsUp', .05, 0]],
  faint: [[0, 'sad', 0, 0], [.4, 'freezeHug', 0, 0], [.75, 'faintFall', 0, 6], [1, 'faintFall', 0, 6]],
  celebration: [[0, 'armsUp', .08, 0], [.35, 'joy', .1, -14], [.65, 'armsWide', .05, 14], [1, 'armsUp', .07, 0]],
  joy: [[0, 'warm', 0, 0], [.4, 'joy', .07, 0], [1, 'joy', .03, 0]],
  anger: [[0, 'anger', 0, 0], [.4, 'pointAccuse', 0, 0], [1, 'anger', 0, 0]],
  sad: [[0, 'sad', 0, 0], [.5, 'kneelCry', 0, 0], [1, 'sad', 0, 0]],
  surprise: [[0, 'surprise', .05, 0], [.5, 'recoil', 0, 0], [1, 'surprise', 0, 0]],
};
export const RENOVATION_ACT_POSES = Object.freeze(Object.keys(ACTS));

// Where an act is at progress u (0..1): the two keyframe poses to blend, the blend,
// lift and yaw. Pure, so the choreography is testable without a rig.
export function renovationActFrame(actId, u) {
  const keys = ACTS[actId] || ACTS.joy;
  const t = Math.max(0, Math.min(1, u));
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a, lift0, yaw0] = keys[i], [t1, b, lift1, yaw1] = keys[i + 1];
  const raw = t1 > t0 ? Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) : 1;
  const k = raw * raw * (3 - 2 * raw);
  return { a, b, k, lift: lift0 + (lift1 - lift0) * k, yaw: yaw0 + (yaw1 - yaw0) * k };
}

export default {
  id: 'renovation', venue: 'cabin', name: '破屋翻修', seconds: 30, interactive: true,
  says: Object.freeze([[.4, '好冷……幫我把這間破屋修好吧。']]),
  async build({ rig, venue }) {
    const PQ = rig.compile(POSE);
    let seenSeq = 0, actStart = 0;
    return {
      frame(s, aspect) {
        const warmth = venue?.renovationWarmth || 0;
        const u = Math.max(0, Math.min(1, warmth / 7));
        const act = venue?.renovationAct || null;
        if (act && act.seq !== seenSeq) { seenSeq = act.seq; actStart = s; }
        // Choreography keeps its own 2.8–4 s pace; durationMs may run longer while the
        // slow subtitles type and hold, and she simply holds the mood pose after.
        const actU = act ? (s - actStart) / (Math.min(act.durationMs || 3000, 4000) / 1000) : 2;
        const acting = act && actU < 1.15;
        const shiver = warmth < 3 ? Math.sin(s * 26) * .012 * (1 - warmth / 3) : 0;
        let camPush = 0;
        if (acting) {
          const f = renovationActFrame(act.id, actU);
          rig.lift(rig.stand(PQ, f.a, f.b, f.k, shiver, 0, Math.sin(s * .35) * 4 + f.yaw, 0, 0) + f.lift);
          camPush = Math.sin(Math.min(1, actU) * Math.PI) * .9;
        } else {
          const from = u < .5 ? 'cold' : 'cool', to = u < .5 ? 'cool' : 'warm', k = u < .5 ? u * 2 : (u - .5) * 2;
          const mood = venue?.renovationMood;
          const hold = mood && POSE[mood] && actU < 3 ? mood : null;
          rig.lift(rig.stand(PQ, hold || from, hold || to, hold ? 0 : k, shiver, 0, Math.sin(s * .35) * 4, 0, 0));
        }
        const portrait = aspect < 1;
        return {
          camera: {
            pos: [Math.sin(s * .07) * .7, portrait ? 2.0 : 1.7, (portrait ? 6.6 : 5.4) - camPush],
            look: [0, 1.25, -1.4],
            fov: portrait ? 62 : 48,
          },
          // Stage subtitles are the panel's (level-panel.js), timed with the act and
          // styled narrator vs Luna; the show caption slot stays empty so nothing doubles.
          caption: '', banner: '',
          venue: { t: s },
        };
      },
      dispose() {},
    };
  },
};
