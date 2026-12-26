import { lesson, ease, BASE, DOWN } from '../kit.js?v=0.20.110';
import { sourced } from '../references.js?v=0.20.110';

// 訓練重點 PDF 單槓組「手臂旋轉」: 控制速度不要甩、肩胛穩定不聳肩. Arms out at shoulder height,
// circles from small to large, forward then back (about 15 s each way, the PDF's 每側 15–30 秒).
const UP = 4, ONE = 16, PAUSE = 4, LAP = 4;
export default lesson({
  id: 'arm-circles', name: '手臂旋轉', english: 'Arm circles', duration: UP + ONE + PAUSE + ONE + UP,
  ...sourced('arm-circles'),
  description: '雙臂平舉，往前畫圈由小到大，再往後畫圈。',
  holds: [[UP, UP + ONE, 'arm-circles-forward'], [UP + ONE + PAUSE, UP + 2 * ONE + PAUSE, 'arm-circles-back']],
  motion(t) {
    const end = UP + 2 * ONE + PAUSE, lift = t < UP ? ease(t / UP) : t < end ? 1 : 1 - ease((t - end) / UP);
    const forward = t >= UP && t < UP + ONE, back = t >= UP + ONE + PAUSE && t < end;
    const start = forward ? UP : UP + ONE + PAUSE, along = (t - start) / ONE;
    const size = forward || back ? (.12 + .23 * along) * Math.min(1, along * 4, (1 - along) * 4) : 0;
    const turn = (back ? 1 : -1) * /* forward: from the front down, back and up over the top, as in front crawl */ 2 * Math.PI * (t - start) / LAP;
    const arm = DOWN + (Math.PI / 2 - DOWN) * lift + size * Math.sin(turn), depth = BASE.depth * (1 - lift) + Math.tan(size) * Math.cos(turn);
    const side = { arm, forearm: arm, depth, forearmDepth: depth };
    return { ...BASE, armAngle: arm, left: side, right: { ...side } };
  },
  cue(t) {
    if (t < UP) return { label: '雙臂平舉', cue: '雙臂從兩側平舉到肩膀高度，肩膀往下放鬆。' };
    if (t < UP + ONE) return { label: '往前畫圈', cue: '手臂往前畫圈，從小圈慢慢變大，控制速度不要甩。' };
    if (t < UP + ONE + PAUSE) return { label: '換方向', cue: '停一下，肩胛穩定，不要聳肩。' };
    if (t < UP + 2 * ONE + PAUSE) return { label: '往後畫圈', cue: '換往後畫圈，一樣由小到大，慢慢來。' };
    return { label: '放下手臂', cue: '雙臂慢慢放回身側。' };
  },
  caution: '肩膀有傷或剛動過手術，先諮詢專業人員。',
  muscle: '三角肌、斜方肌、前鋸肌',
  breath: '自然呼吸，畫圈時不要憋氣',
  tip: '雙臂平舉到肩膀高度，畫圈由小到大，控制速度不要甩；肩膀往下放鬆，不要聳肩。肩膀有傷或剛動過手術，先諮詢專業人員。有疼痛就馬上停。',
  guidance: [
    [0, '手臂旋轉，雙臂平舉。'],
    [UP, '往前畫圈，由小到大。'],
    [UP + ONE, '停一下，換方向。'],
    [UP + ONE + PAUSE, '往後畫圈，不要甩。'],
    [UP + 2 * ONE + PAUSE, '雙臂慢慢放下。'],
  ],
});
