import { lesson, ease, BASE, DOWN, symmetric } from '../kit.js?v=0.20.121';
import { sourced } from '../references.js?v=0.20.121';

// 訓練重點 PDF 直立組「向前馬步」: 前膝不超過腳尖太多、後膝朝地、軀幹直立. Right foot forward, then
// left; each side held 20 s (the PDF's 每側 15–30 秒).
const IN = 5, HOLD = 20, OUT = 5, SIDE = IN + HOLD + OUT, STRIDE = .35, BACK = 1.06;
const depth = (t) => t < IN ? ease(t / IN) : t < IN + HOLD ? 1 : t < SIDE ? 1 - ease((t - IN - HOLD) / OUT) : 0;
export default lesson({
  id: 'lunge', name: '弓箭步', also: ['向前馬步', '向前马步'] /* the PDF's name, still heard */, english: 'Forward lunge', duration: 2 * SIDE,
  ...sourced('lunge'),
  description: '一腳往前跨，前膝在腳踝上方，後膝往地面彎，上身直立，左右各停留。',
  holds: [[IN, IN + HOLD, 'lunge-right'], [SIDE + IN, SIDE + IN + HOLD, 'lunge-left']],
  motion(t) {
    const second = t >= SIDE, k = depth(second ? t - SIDE : t), arm = DOWN + .1 * k;
    return { ...BASE, armAngle: arm, ...symmetric(arm), lunge: { front: second ? 'left' : 'right', stride: STRIDE * k, wide: 0, back: BACK * k } };
  },
  cue(t) {
    const second = t >= SIDE, s = second ? t - SIDE : t, leg = second ? '左' : '右';
    if (s < IN) return { label: `${leg}腳往前`, cue: `${leg}腳往前跨一大步，後膝慢慢往地面彎。` };
    if (s < IN + HOLD) return { label: '停留', cue: '前膝在腳踝上方，不要超過腳尖太多；上身直立，後膝朝地。' };
    return { label: '回到站姿', cue: '前腳推地，慢慢收回站好。' };
  },
  muscle: '股四頭肌、臀大肌、髂腰肌',
  breath: '吸氣往下彎膝，吐氣站回',
  caution: '膝蓋痛就少彎一點；膝蓋有傷或剛動過手術，先諮詢專業人員。',
  tip: '前腳跨大步，前膝在腳踝上方、不要超過腳尖太多；後膝往地面彎，後腳腳跟抬起；上身直立，不要往前倒。有疼痛就馬上停。',
  guidance: [
    [0, '弓箭步，右腳往前跨。'],
    [IN, '前膝在腳踝上方，後膝朝地。'],
    [IN + 10, '上身直立，自然呼吸。'],
    [IN + HOLD, '前腳推地，收回站好。'],
    [SIDE, '換左腳往前跨。'],
    [SIDE + IN, '後膝朝地，上身直立。'],
    [SIDE + IN + HOLD, '慢慢收回站好。'],
  ],
});
