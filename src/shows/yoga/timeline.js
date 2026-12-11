// 健身房's show: the yoga teacher of the Avatar demo, a 60 s class cut to 30 s (timeline only; the
// posing and camera are in shows/yoga.js). Ported from WangChengYeh/Avatar demo/yoga_gym.js @ fdd5300,
// lines 55–104 (poses, the collarbone share, keys), 137 (head shots) and 158–159 (cues).
// Poses turn each bone about the room's axes in a T-pose: x her left, y up, z forward.
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const ARMS_DOWN = { LeftArm: [[Z, -75]], RightArm: [[Z, 75]] };
const ARMS_UP = { LeftArm: [[Z, 85]], RightArm: [[Z, -85]] };
const POSE = {
  T: { name: 'T 字站姿' },
  down: { name: '預備', ...ARMS_DOWN },
  bow: { name: '敬禮', ...ARMS_DOWN, Spine: [[X, 25]], Spine1: [[X, 20]], Neck: [[X, 15]] },
  up: { name: '手臂上舉', ...ARMS_UP },
  sideL: { name: '側彎', Spine: [[Z, -14]], Spine1: [[Z, -14]], Spine2: [[Z, -14]], LeftArm: [[Z, -38]], RightArm: [[Z, -85]] },
  fold: { name: '前彎', Spine: [[X, 35]], Spine1: [[X, 35]], Spine2: [[X, 25]], Neck: [[X, 10]], ...ARMS_UP },
  back: { name: '後彎', Spine: [[X, -15]], Spine1: [[X, -20]], Spine2: [[X, -20]], Neck: [[X, -20]], ...ARMS_UP },
  warriorL: { name: '戰士二', LeftUpLeg: [[Y, 90], [Z, 60]], LeftLeg: [[X, 60]], RightUpLeg: [[Z, -30]], Neck: [[Y, 45]] },
  treeR: { name: '樹式', RightUpLeg: [[Y, -80], [Z, -50]], RightLeg: [[X, 125]], ...ARMS_UP },
  arabesqueL: { name: '平衡', LeftUpLeg: [[X, 62]], Spine: [[X, 14]], Spine1: [[X, 10]], Neck: [[X, -18]], LeftArm: [[Z, 12]], RightArm: [[Z, -12]] },
  crouch: { name: '跳躍', LeftUpLeg: [[X, -48]], RightUpLeg: [[X, -48]], LeftLeg: [[X, 82]], RightLeg: [[X, 82]], Spine: [[X, 16]],
            LeftArm: [[Z, -62], [X, 25]], RightArm: [[Z, 62], [X, 25]] },
  star: { name: '跳躍', LeftUpLeg: [[Z, 26]], RightUpLeg: [[Z, -26]], LeftArm: [[Z, 48]], RightArm: [[Z, -48]] },
  twistL: { name: '扭轉', Spine: [[Y, 20]], Spine1: [[Y, 20]], Spine2: [[Y, 20]], Neck: [[Y, 20]] },
};
function mirrored(p) {                              // 左右對調：繞 y、z 的角度變號
  const o = { name: p.name };
  for (const [k, v] of Object.entries(p)) {
    if (k === 'name') continue;
    const k2 = k.startsWith('Left') ? 'Right' + k.slice(4) : k.startsWith('Right') ? 'Left' + k.slice(5) : k;
    o[k2] = v.map(([ax, d]) => [ax, ax === X ? d : -d]);
  }
  return o;
}
POSE.sideR = mirrored(POSE.sideL); POSE.warriorR = mirrored(POSE.warriorL); POSE.twistR = mirrored(POSE.twistL);
// 手舉過頭不是只轉上臂：鎖骨（Shoulder）分擔一部分，跟人一樣。全部給上臂，肩膀頂會凹一塊（人，2026-12-02：「手臂舉直，肩膀有凹洞」）
// 上臂往上超過 45° 的部分，鎖骨最多分擔 30°（85° 時 30°）
for (const p of Object.values(POSE)) for (const [side, up] of [['Left', 1], ['Right', -1]]) {
  const t = p[side + 'Arm'];
  if (!t || t.length !== 1 || t[0][0] !== Z || p[side + 'Shoulder']) continue;
  const a = up * t[0][1], share = Math.min(30, Math.max(0, (a - 45) * 0.75));
  if (share > 0) { p[side + 'Shoulder'] = [[Z, up * share]]; p[side + 'Arm'] = [[Z, up * (a - share)]]; }
}

// 時間表：[秒, 姿勢, 離地（公尺）]
const KEYS = [
  [0, 'T'], [1.5, 'down'], [3, 'bow'], [4.5, 'down'],
  [6, 'up'], [8, 'sideL'], [10, 'up'], [11.5, 'sideR'], [13.5, 'up'],
  [15.5, 'fold'], [17.5, 'fold'], [19.5, 'up'], [21.5, 'back'], [23, 'back'], [24.5, 'up'],
  [26, 'T'], [27.5, 'twistL'], [29, 'twistR'], [30.5, 'T'],
  [32, 'warriorL'], [34.5, 'warriorL'], [36, 'T'], [37.5, 'warriorR'], [40, 'warriorR'], [41.5, 'up'],
  [43, 'treeR'], [47, 'treeR'], [48.5, 'T'],
  [50, 'arabesqueL'], [52, 'arabesqueL'], [53.2, 'down'],
  [53.8, 'crouch'], [54.25, 'star', 0.24], [54.7, 'crouch'], [55.15, 'star', 0.24], [55.6, 'crouch'], [56.05, 'star', 0.24], [56.6, 'down'],
  [57.3, 'bow'], [58.1, 'down'], [60, 'down'],
];
const CLOSE = [[-2, 2.5], [27.0, 30.6], [43.6, 47.2], [57.9, 62]];
const CUES = [[0, '歡迎，我們開始'], [5.3, '吸氣，手臂上舉'], [7.6, '側彎，肋骨打開'], [11.1, '換邊'], [14.8, '吐氣，前彎'], [20.9, '吸氣，後彎'],
  [26.8, '扭轉，肩膀放鬆'], [31.4, '戰士二，膝蓋對腳尖'], [36.9, '換邊'], [42.4, '樹式，保持平衡'], [49.4, '單腳平衡，看前方'], [53.0, '輕輕跳躍'], [57.4, '很好，謝謝大家']];
// The demo's 60 s → the 30 s played (cuts.json "yoga").
export const CUTS = Object.freeze([[0, 2.2], [5.2, 10.7], [26.7, 30.7], [31.3, 36.3], [42.3, 47.3], [49.3, 52.3], [53, 55.3], [57, 60]]);
export const SECONDS = Math.round(CUTS.reduce((s, [a, b]) => s + b - a, 0) * 100) / 100;
export const cutAt = s => { for (const [a, b] of CUTS) { if (s < b - a) return a + s; s -= b - a; } return CUTS.at(-1)[1] - 1e-3; };
export { POSE, KEYS, CLOSE, CUES };
