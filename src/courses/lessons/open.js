import { lesson, ease, BASE, DOWN, symmetric } from '../kit.js?v=0.20.108';
import { sourced } from '../references.js?v=0.20.108';

export default lesson({
  id: 'open', name: '展臂開胸', english: 'Standing chest opening', duration: 20,
  ...sourced('open'),
  description: '雙臂向兩側展開、掌心朝前，胸口微微抬起、手臂往後舒展，再放回身側。',
  holds: [[6, 14, 'open-hold']],
  motion(t) {
    const amount = t < 6 ? ease(t / 6) : t < 14 ? 1 : 1 - ease((t - 14) / 6), a = DOWN + (Math.PI / 2 - DOWN) * amount;
    return { ...BASE, armAngle: a, depth: .06 - .46 * amount, palm: amount, chest: .17 * amount, ...symmetric(a) };
  },
  cue(t) {
    if (t < 6) return { label: '緩緩展臂', cue: '吸氣，雙臂向兩側打開到肩膀高度，肩胛往後往下收。' };
    if (t < 14) return { label: '展胸停留', cue: '掌心朝前，胸口微微抬起，雙臂往後，下背不要拱。' };
    return { label: '慢慢收回', cue: '將雙臂放回身側，完成這段練習。' };
  },
  // The camera sees only the image plane: it cannot confirm the chest opening backward.
  matchedMessage: '影像平面的展臂接近課程目標；無法確認向後開胸。',
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  observe(hold, { points, shoulder, torso, ratio, width, seen, hint }) {
    const level = [15, 16].every((i) => Math.abs(points[i].y - shoulder.y) < torso * .3);
    const spread = Math.abs(points[15].x - points[16].x) * ratio > width * 1.5;
    return level && spread
      ? seen('open-seen', '目前觀察到雙臂展開，雙手接近肩膀高度；鏡頭無法確認向後開胸。')
      : hint('open-level', '請觀察雙臂是否展開、雙手是否接近肩膀高度。');
  },
  caution: '肩膀有傷或剛動過手術，先諮詢專業人員。',
  muscle: '胸口和肩膀前側伸展',
  breath: '吸氣打開手臂和胸口，吐氣放鬆',
  tip: '雙臂向兩側打開，肩膀放鬆。胸口輕輕舒展，不要聳肩或勉強向後拉。肩膀有傷或剛動過手術，先諮詢專業人員。有疼痛就馬上停。',
  guidance: [
    [0, '展臂開胸，向兩側打開。'],
    [6, '肩膀放鬆，胸口輕輕打開。'],
    [10, '自然呼吸，不要聳肩。'],
    [14, '慢慢收手，回到身側。'],
  ],
});
