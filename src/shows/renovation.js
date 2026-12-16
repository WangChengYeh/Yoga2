// 破屋翻修's show: not a timed performance but the interactive renovation game
// (flow/renovation-game.js owns the choices; flow/level-panel.js draws them in the bottom
// bar). The show player holds it open (interactive: no clock end) until the person finishes
// the choices and taps 去瑜伽墊， or skips. Luna shivers with her arms crossed while the
// cabin is cold and relaxes as the venue warms up (venue.renovationWarmth).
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
const POSE = {
  // Arms crossed tight, shoulders up, head down: freezing.
  cold: { ...STAND, ...arm(L, -48, 38, 118, 70), ...arm(R, -48, 38, 118, 70), Spine: [[X, 9]], Spine1: [[X, 7]], Neck: [[X, 10]] },
  // Hands together in front, still chilly but hopeful.
  cool: { ...STAND, ...arm(L, -58, 30, 78, 65), ...arm(R, -58, 30, 78, 65), Spine: [[X, 4]], Neck: [[X, 4]] },
  // Relaxed, arms open a little: warm at last.
  warm: { ...STAND, ...arm(L, -40, 26, 42, 55), ...arm(R, -40, 26, 42, 55), Neck: [[Z, 3]] },
  // 喜怒哀驚 after each choice (the model has no face morphs we can drive, so the body
  // acts it and the bottom bar shows the emoji + her line — renovation-game.js MOODS).
  joy: { ...STAND, ...arm(L, 55, 18, 30, 40), ...arm(R, 55, 18, 30, 40), Neck: [[Z, 4]] },
  anger: { ...STAND, ...arm(L, -62, 34, 96, 66), ...arm(R, -30, 10, 18, 40), Spine: [[X, 5]], Neck: [[X, 6]] },
  sad: { ...STAND, ...arm(L, -52, 22, 60, 60), ...arm(R, -52, 22, 60, 60), Spine: [[X, 11]], Spine1: [[X, 8]], Neck: [[X, 15]] },
  surprise: { ...STAND, ...arm(L, 28, 42, 74, 55), ...arm(R, 28, 42, 74, 55), Spine: [[X, -4]], Neck: [[X, -6]] },
};

export default {
  id: 'renovation', venue: 'cabin', name: '破屋翻修', seconds: 30, interactive: true,
  says: Object.freeze([[.4, '好冷……幫我把這間破屋修好吧。']]),
  async build({ rig, venue }) {
    const PQ = rig.compile(POSE);
    return {
      frame(s, aspect) {
        const warmth = venue?.renovationWarmth || 0;
        const u = Math.max(0, Math.min(1, warmth / 7));
        // Cold → warm as the choices land; a shiver on top while it is still cold.
        const shiver = warmth < 3 ? Math.sin(s * 26) * .012 * (1 - warmth / 3) : 0;
        const mood = venue?.renovationMood;
        const from = u < .5 ? 'cold' : 'cool', to = u < .5 ? 'cool' : 'warm', k = u < .5 ? u * 2 : (u - .5) * 2;
        // Her expression pose from the last choice holds until the next one; the cold
        // shiver still rides on top while the house is cold.
        const acting = mood && POSE[mood];
        const bounce = mood === 'joy' && acting ? Math.abs(Math.sin(s * 5)) * .05 : 0;
        rig.lift(rig.stand(PQ, acting ? mood : from, acting ? mood : to, acting ? 0 : k, shiver + bounce, 0, Math.sin(s * .35) * 4, 0, 0));
        const portrait = aspect < 1;
        return {
          camera: {
            pos: [Math.sin(s * .07) * .7, portrait ? 2.0 : 1.7, portrait ? 6.6 : 5.4],
            look: [0, 1.25, -1.4],
            fov: portrait ? 62 : 48,
          },
          caption: warmth < 2 ? '寒風灌進破屋，Luna 冷得發抖…' : warmth < 5 ? '屋子慢慢暖起來了。' : '好暖！這間小屋活過來了。',
          banner: '破屋翻修',
          venue: { t: s },
        };
      },
      dispose() {},
    };
  },
};
