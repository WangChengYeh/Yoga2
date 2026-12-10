import { lesson, rise, BASE, DOWN, UP, NO_LOWER, NO_RAISE } from '../kit.js?v=0.12.2';

// A left-hand cue never says the right hand, and the other way round.
const NO_RIGHT = /右手/, NO_LEFT = /左手/;
const both = (a, b) => new RegExp(`${a.source}|${b.source}`);

export default lesson({
  id: 'alternate', name: '左右單手上舉', english: 'Alternating arm raise', duration: 26,
  description: '先舉起左手，停留後放下；再換右手。另一手輕鬆放在身側。',
  holds: [[4, 9, 'alternate-left'], [17, 22, 'alternate-right']],
  motion(t) {
    const left = DOWN + (UP - DOWN) * rise(t, 4, 9, 13), right = DOWN + (UP - DOWN) * rise(Math.max(0, t - 13), 4, 9, 13);
    return { ...BASE, armAngle: Math.max(left, right), left: { arm: left, forearm: left }, right: { arm: right, forearm: right } };
  },
  cue(t) {
    if (t < 4) return { label: '舉起左手', cue: '教練舉起她的左手；請舉你自己的左手，右手放在身側。' };
    if (t < 9) return { label: '左手停留', cue: '左手往上延伸，肩膀放鬆，自然呼吸。' };
    if (t < 13) return { label: '放下左手', cue: '左手慢慢放回身側，準備換手。' };
    if (t < 17) return { label: '舉起右手', cue: '換舉你自己的右手，左手放在身側。' };
    if (t < 22) return { label: '右手停留', cue: '右手往上延伸，身體保持直立。' };
    return { label: '放下右手', cue: '右手慢慢放回身側。' };
  },
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  // Only the named hand above the head; the other stays below the shoulders.
  observe(hold, { points, shoulder, torso, seen, hint }) {
    const left = hold === 'alternate-left', up = left ? 15 : 16, down = left ? 16 : 15, side = left ? '左' : '右';
    if (points[down].y < shoulder.y) return hint('alternate-other', `這段只舉${side}手，另一隻手放在身側。`);
    return points[up].y < points[0].y - torso * .05
      ? seen('alternate-seen', `目前觀察到你的${side}手高於頭部。`)
      : hint('alternate-hand', `請舉起你自己的${side}手；留意身體左右，而非畫面左右。`);
  },
  tip: '一次只舉一隻手，舉你自己的左手或右手，另一手輕鬆放在身側。身體站直，不要往旁邊倒。',
  guidance: [
    [0, '舉起你的左手，右手放鬆。', { need: /左手/, allow: ['raise'], ban: both(NO_LOWER, NO_RIGHT) }],
    [4, '左手往上延伸，自然呼吸。', { need: /左手|延伸|呼吸/, ban: NO_RIGHT }],
    [9, '左手慢慢放下。', { need: /放下|放回|收回/, allow: ['lower'], ban: both(NO_RAISE, NO_RIGHT) }],
    [13, '換舉起你的右手。', { need: /右手/, allow: ['raise'], ban: both(NO_LOWER, NO_LEFT) }],
    [17, '右手往上延伸，身體站直。', { need: /右手|延伸|站直/, ban: NO_LEFT }],
    [22, '右手慢慢放下。', { need: /放下|放回|收回/, allow: ['lower'], ban: both(NO_RAISE, NO_LEFT) }],
  ],
});
