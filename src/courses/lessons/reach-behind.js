import { lesson, ease, BASE, DOWN } from '../kit.js?v=0.20.121';
import { sourced } from '../references.js?v=0.20.121';

// 訓練重點 PDF 直立組「手後背接觸」: 一手從上一手從下、不要硬拉、慢慢靠近. Each side held 15 s.
const IN = 5, HOLD = 15, OUT = 4, SIDE = IN + HOLD + OUT;
const amount = (t) => t < IN ? ease(t / IN) : t < IN + HOLD ? 1 : t < SIDE ? 1 - ease((t - IN - HOLD) / OUT) : 0;
// The top hand comes over the shoulder and down the back; the bottom hand goes behind and up.
// The top forearm goes up past the head and folds behind it (5.52 rad, past 180°), so the upper arm turns out on the way as in 仙人掌; the
// bottom one slides in along the back (-2.1). The other way round (-.76, 4.18) each arm had to turn over half way (issue 2031).
const top = (k) => ({ arm: DOWN + (2.9 - DOWN) * k, forearm: DOWN + (5.52 - DOWN) * k, depth: BASE.depth - .25 * k, forearmDepth: BASE.depth - .2 * k });
// The bottom arm comes a little away from her side (off), goes back, then the hand slides in and up along her back: straight in, it went through her.
const bottom = (k) => {
  const off = .12 * Math.sin(Math.PI * k ** .4);
  return { arm: DOWN + (.3 - DOWN) * k + off, forearm: DOWN + (-2.1 - DOWN) * k ** 2 + off, depth: BASE.depth - .6 * k, forearmDepth: BASE.depth * (1 - k) - .7 * Math.sin(Math.PI * k ** .6) };
};
export default lesson({
  id: 'reach-behind', name: '手後背接觸', english: 'Hands meet behind the back', duration: 2 * SIDE,
  ...sourced('reach-behind'),
  description: '一手從肩膀上方往下，一手從背後往上，慢慢靠近，左右換邊。',
  holds: [[IN, IN + HOLD, 'reach-behind-right'], [SIDE + IN, SIDE + IN + HOLD, 'reach-behind-left']],
  motion(t) {
    const second = t >= SIDE, k = amount(second ? t - SIDE : t);
    const up = top(k), low = bottom(k);
    return { ...BASE, armAngle: Math.max(up.arm, low.arm), left: second ? up : low, right: second ? low : up, behind: second ? { left: k, right: -k } : { left: -k, right: k } };
  },
  cue(t) {
    const second = t >= SIDE, s = second ? t - SIDE : t, hand = second ? '左' : '右';
    if (s < IN) return { label: `${hand}手在上`, cue: `${hand}手舉起從肩膀上方往下，另一手從背後往上。` };
    if (s < IN + HOLD) return { label: '慢慢靠近', cue: '兩手在背後慢慢靠近，頭不往前低；碰不到也沒關係，不要硬拉。' };
    return { label: '放下手臂', cue: '雙手慢慢放回身側。' };
  },
  caution: '高血壓：手放胸前，不要舉過頭；肩膀有傷或剛動過手術，先諮詢專業人員；碰不到就拉毛巾，不要硬拉。',
  muscle: '旋轉肌群、胸大肌、背闊肌',
  breath: '吸氣挺胸，吐氣手往背後靠近',
  tip: '一手從上一手從下，在背後慢慢靠近；碰不到可以拉一條毛巾，不要硬拉。肩膀放鬆，身體站直。有疼痛就馬上停。',
  guidance: [
    [0, '手後背接觸，右手在上；高血壓手放胸前。'],
    [IN, '兩手慢慢靠近，不要硬拉。'],
    [IN + HOLD, '雙手放下。'],
    [SIDE, '換左手在上。'],
    [SIDE + IN, '慢慢靠近，自然呼吸。'],
    [SIDE + IN + HOLD, '雙手放下。'],
  ],
});
