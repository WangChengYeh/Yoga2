import { lesson, rise, BASE, DOWN, symmetric } from '../kit.js?v=0.20.119';
import { sourced } from '../references.js?v=0.20.119';

export default lesson({
  id: 'cactus', name: '仙人掌手臂', english: 'Cactus arms', duration: 18,
  ...sourced('cactus'),
  description: '雙臂往旁邊抬到肩膀高度，邊抬邊把上臂往外轉，手肘彎成直角、掌心朝前，停留後放下。',
  holds: [[5, 13, 'cactus-hold']],
  // Upper arms to shoulder height while the elbows bend; forearms end pointing up. The upper arms turn out on the way by themselves:
  // an elbow bends only to its crease (rig.js hinge, issue 2019).
  motion(t) {
    const amount = rise(t, 5, 13, 18), arm = DOWN + (Math.PI / 2 - DOWN) * amount, forearm = arm + (Math.PI / 2) * amount;
    return { ...BASE, armAngle: arm, ...symmetric(arm, forearm) };
  },
  cue(t) {
    if (t < 5) return { label: '打開手臂', cue: '手往旁邊抬，上臂同時往外轉；手肘彎成直角，掌心朝前。' };
    if (t < 13) return { label: '仙人掌停留', cue: '肩膀放鬆往下，手肘保持在肩膀高度，自然呼吸。' };
    return { label: '慢慢放下', cue: '上臂往內轉回來，手肘伸直，雙臂回到身側。' };
  },
  // What the camera checks in a hold (pose-rules.js gives the measured body:
  // points are MediaPipe landmarks; 15/16 are the person's own left/right wrist).
  // Elbows near shoulder height and wrists above the elbows.
  observe(hold, { points, shoulder, torso, seen, hint }) {
    const elbows = [13, 14].every((i) => Math.abs(points[i].y - shoulder.y) < torso * .3);
    const forearmsUp = points[15].y < points[13].y - torso * .2 && points[16].y < points[14].y - torso * .2;
    if (!elbows) return hint('cactus-elbows', '請觀察手肘是否抬到接近肩膀高度。');
    return forearmsUp
      ? seen('cactus-seen', '目前觀察到手肘接近肩膀高度，前臂朝上。')
      : hint('cactus-forearms', '手肘到肩膀高度了；前臂可以慢慢朝上。');
  },
  caution: '肩膀有傷或剛動過手術，先諮詢專業人員。',
  muscle: '肩膀、旋轉肌群、肩胛間肌肉',
  breath: '吸氣手肘往後打開，吐氣放鬆肩膀',
  tip: '手往旁邊抬的時候，上臂要跟著往外轉，轉到掌心朝前；只抬不轉，肩膀容易夾到。上臂抬到肩膀高度，手肘彎成直角、前臂朝上，像仙人掌。肩膀放鬆往下，不要聳肩。肩膀有傷或剛動過手術，先諮詢專業人員。有疼痛就馬上停。',
  guidance: [
    [0, '仙人掌手臂，邊抬邊往外轉。'],
    [5, '手肘彎成直角，掌心朝前。'],
    [9, '肩膀放鬆，保持自然呼吸。'],
    [13, '手臂轉回來，慢慢放下。'],
  ],
});
