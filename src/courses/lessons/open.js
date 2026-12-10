import { lesson, ease, BASE, DOWN, symmetric, NO_RAISE } from '../kit.js?v=0.12.2';

export default lesson({
  id: 'open', name: '展臂開胸', english: 'Standing chest opening', duration: 20,
  description: '雙臂向兩側展開，輕輕向後舒展，再放回身側。',
  holds: [[6, 14, 'open-hold']],
  motion(t) {
    const amount = t < 6 ? ease(t / 6) : t < 14 ? 1 : 1 - ease((t - 14) / 6), a = DOWN + (Math.PI / 2 - DOWN) * amount;
    return { ...BASE, armAngle: a, depth: .06 - .3 * amount, ...symmetric(a) };
  },
  cue(t) {
    if (t < 6) return { label: '緩緩展臂', cue: '觀察雙臂向兩側打開，維持自然呼吸。' };
    if (t < 14) return { label: '展胸停留', cue: '雙臂微微向後，保持身體直立。' };
    return { label: '慢慢收回', cue: '將雙臂放回身側，完成這段練習。' };
  },
  // The camera sees only the image plane: it cannot confirm the chest opening backward.
  matchedMessage: '影像平面的展臂接近課程目標；無法確認向後開胸。',
  tip: '雙臂向兩側打開，肩膀放鬆。胸口輕輕舒展，不要聳肩或勉強向後拉。',
  guidance: [
    [0, '展臂開胸，向兩側打開。', { need: /打開|展臂|展開|開胸/, allow: ['open'] }],
    [6, '肩膀放鬆，胸口輕輕打開。', { need: /打開|展臂|展開|胸口/, allow: ['open'] }],
    [10, '自然呼吸，不要聳肩。', { need: /呼吸|聳肩/ }],
    [14, '慢慢收手，回到身側。', { need: /收手|收回|放回|放下/, allow: ['lower', 'center'], ban: NO_RAISE }],
  ],
});
