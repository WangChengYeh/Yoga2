import { lesson, rise, BASE, DOWN, symmetric, NO_LOWER, NO_RAISE } from '../kit.js?v=0.12.2';

export default lesson({
  id: 'star', name: '星星式', english: 'Star pose', duration: 20,
  description: '雙腳向兩側打開，雙臂斜上舉成 V 字，像一顆星星，停留後收回。',
  holds: [[5, 15, 'star-hold']],
  motion(t) {
    const amount = rise(t, 5, 15, 20), a = DOWN + (Math.PI * .75 - DOWN) * amount;
    return { ...BASE, armAngle: a, legSpread: .26 * amount, ...symmetric(a) };
  },
  cue(t) {
    if (t < 5) return { label: '打開成星星', cue: '雙腳向兩側踏開，雙臂斜上舉成 V 字。' };
    if (t < 15) return { label: '星星停留', cue: '雙腳踩穩，手指往外延伸，自然呼吸。' };
    return { label: '慢慢收回', cue: '雙臂放下，雙腳收回併攏站好。' };
  },
  tip: '雙腳向兩側踏開、踩穩，雙臂斜上舉成 V 字。站不穩時腳可以收小一點。',
  guidance: [
    [0, '星星式，雙腳打開，雙手斜上舉。', { need: /星星|雙腳|打開/, allow: ['raise', 'open'], ban: NO_LOWER }],
    [5, '雙腳踩穩，手指往外延伸。', { need: /踩穩|延伸|雙腳/, allow: ['open'] }],
    [10, '保持自然呼吸，不要憋氣。', { need: /呼吸|憋氣/ }],
    [15, '雙手放下，雙腳收回。', { need: /放下|收回|收腳/, allow: ['lower', 'center'], ban: NO_RAISE }],
  ],
});
