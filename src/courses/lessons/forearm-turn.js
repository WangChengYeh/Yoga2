import { lesson, ease, BASE, DOWN } from '../kit.js?v=0.20.120';
import { sourced } from '../references.js?v=0.20.120';

// 訓練重點 PDF 直立組「雙手彈力繩轉動」: 手肘固定在身側、只轉前臂. Without a band: elbows bent
// 90° by the sides, forearms swing out and back in, slowly (6 times in 30 s).
const IN = 4, TURNS = 30, LAP = 5, OUT = 4, ELBOW = .2;
export default lesson({
  id: 'forearm-turn', name: '前臂外轉', english: 'Forearm turn-out', duration: IN + TURNS + OUT,
  ...sourced('forearm-turn'),
  description: '手肘貼在身側彎 90 度，前臂慢慢往外轉開再轉回來。',
  holds: [[IN, IN + TURNS, 'forearm-turn']],
  motion(t) {
    const bent = t < IN ? ease(t / IN) : t < IN + TURNS ? 1 : 1 - ease((t - IN - TURNS) / OUT);
    // forearmDepth: 4 points the forearm almost straight ahead, .6 about 60° out.
    const open = t >= IN && t < IN + TURNS ? (1 - Math.cos(2 * Math.PI * (t - IN) / LAP)) / 2 : 0;
    const arm = DOWN + (ELBOW - DOWN) * bent, forearm = DOWN + (Math.PI / 2 - DOWN) * bent, ahead = BASE.depth + (4 - BASE.depth) * bent - 3.4 * open;
    const side = { arm, forearm, depth: BASE.depth, forearmDepth: ahead };
    return { ...BASE, armAngle: arm, left: side, right: { ...side } };
  },
  cue(t) {
    if (t < IN) return { label: '手肘貼身', cue: '手肘貼在身體兩側，彎成 90 度，前臂朝前。' };
    if (t < IN + TURNS) return { label: '前臂外轉', cue: '手肘不動，肩胛輕輕往後收，前臂慢慢往外轉開，再慢慢轉回來。' };
    return { label: '放下手臂', cue: '前臂慢慢放下，手回到身側。' };
  },
  caution: '肩膀有傷或剛動過手術，先諮詢專業人員。',
  muscle: '旋轉肌群、三角肌、斜方肌',
  breath: '自然呼吸，轉前臂時不要憋氣',
  tip: '手肘固定在身體兩側、彎成 90 度，只轉前臂，不要把手肘往外打開。有彈力繩可以拉著做。肩膀有傷或剛動過手術，先諮詢專業人員。有疼痛就馬上停。',
  guidance: [
    [0, '前臂外轉，手肘貼身。'],
    [IN, '前臂往外轉開，再轉回來。'],
    [IN + 15, '手肘不離開身體。'],
    [IN + TURNS, '手慢慢放下。'],
  ],
});
