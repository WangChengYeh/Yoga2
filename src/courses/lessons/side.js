import { lesson, ease, BASE, DOWN, symmetric, NO_LOWER, NO_RAISE } from '../kit.js?v=0.12.2';

export default lesson({
  id: 'side', name: '左右側伸展', english: 'Standing side stretch', duration: 32,
  description: '雙臂上舉，依序向兩側輕輕伸展，再回到站姿。',
  holds: [[8, 12, 'side-right'], [20, 24, 'side-left']],
  motion(t) {
    const raised = t < 4 ? ease(t / 4) : t < 28 ? 1 : 1 - ease((t - 28) / 4);
    let lean = 0;
    if (t >= 4 && t < 8) lean = .28 * ease((t - 4) / 4);
    else if (t < 12 && t >= 8) lean = .28;
    else if (t < 16 && t >= 12) lean = .28 * (1 - ease((t - 12) / 4));
    else if (t < 20 && t >= 16) lean = -.28 * ease((t - 16) / 4);
    else if (t < 24 && t >= 20) lean = -.28;
    else if (t < 28 && t >= 24) lean = -.28 * (1 - ease((t - 24) / 4));
    const a = DOWN + (Math.PI - .36) * raised;
    return { ...BASE, armAngle: a, lean: lean || 0, ...symmetric(a) };
  },
  cue(t) {
    if (t < 4) return { label: '雙臂上舉', cue: '先回到直立，再將雙臂慢慢上舉。' };
    if (t < 12) return { label: '教練右側伸展', cue: '觀察教練向她的右側輕輕彎身，雙腳保持不動。' };
    if (t < 16) return { label: '回到中間', cue: '慢慢回正，準備換另一側。' };
    if (t < 24) return { label: '教練左側伸展', cue: '換到教練的左側，保持自然呼吸。' };
    if (t < 28) return { label: '回到中間', cue: '上半身回正，準備放下雙臂。' };
    return { label: '回到站姿', cue: '雙臂慢慢回到身側。' };
  },
  tip: '先站穩，雙臂上舉，再跟教練輕輕側彎。胸口朝前，不要往前倒，也不要憋氣；回到中間後再換邊。',
  guidance: [
    [0, '左右側伸展，雙手舉高。', { need: /上舉|舉高|抬高|舉起|往上/, allow: ['raise'], ban: NO_LOWER }],
    [4, '跟教練側彎，雙腳穩住。', { need: /側彎|側伸|側身|彎身/, allow: ['side'] }],
    [8, '腰側拉長，保持自然呼吸。', { need: /呼吸/ }],
    [12, '慢慢回到中間。', { need: /中間|回正|直立/, allow: ['center'] }],
    [16, '換邊，輕輕側彎。', { need: /換邊|另一側|另外一側/, allow: ['side'], switchSide: true }],
    [20, '胸口朝前，不要憋氣。', { need: /呼吸|憋氣/ }],
    [24, '慢慢回到中間。', { need: /中間|回正|直立/, allow: ['center'] }],
    [28, '雙手放下，回到站姿。', { need: /放下|放回|收回/, allow: ['lower', 'center'], ban: NO_RAISE }],
  ],
});
