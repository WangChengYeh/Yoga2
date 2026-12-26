import { lesson, ease, BASE, DOWN, symmetric } from '../kit.js?v=0.20.106';
import { sourced } from '../references.js?v=0.20.106';

// 訓練重點 PDF 直立組「兩腿水平拉筋」: 背打直、從髖關節前傾、不弓背. Feet wide, hinge from the hips
// with a flat back, held 20 s.
const OPEN = 4, DOWNTIME = 5, HOLD = 20, UPTIME = 5, CLOSE = 4, SPREAD = .44, FOLD = 1.46;
const at = [OPEN, OPEN + DOWNTIME, OPEN + DOWNTIME + HOLD, OPEN + DOWNTIME + HOLD + UPTIME];
export default lesson({
  id: 'wide-fold', name: '兩腿水平拉筋', english: 'Wide-legged forward bend', duration: at[3] + CLOSE,
  ...sourced('wide-fold'),
  anyDepth: true,  // 「有拉伸感就好，不要硬撐」: a shallower fold than hers is right
  description: '雙腳打開一大步，背打直，從髖關節往前傾，雙手扶在小腿上，停留後慢慢起身。',
  holds: [[at[1], at[2], 'wide-fold-hold']],
  motion(t) {
    const legs = t < OPEN ? ease(t / OPEN) : t < at[3] ? 1 : 1 - ease((t - at[3]) / CLOSE);
    const fold = t < OPEN ? 0 : t < at[1] ? ease((t - OPEN) / DOWNTIME) : t < at[2] ? 1 : t < at[3] ? 1 - ease((t - at[2]) / UPTIME) : 0;
    return { ...BASE, armAngle: DOWN, ...symmetric(DOWN), legSpread: SPREAD * legs, fold: FOLD * fold };
  },
  cue(t) {
    if (t < OPEN) return { label: '雙腳打開', cue: '雙腳往兩側踏開一大步，腳尖朝前。' };
    if (t < at[1]) return { label: '從髖前傾', cue: '背打直，從髖關節慢慢往前傾，不要弓背。' };
    if (t < at[2]) return { label: '停留', cue: '雙手扶在小腿上，背保持平直，髖在腳踝上方，有拉伸感就好，不要硬撐。' };
    if (t < at[3]) return { label: '慢慢起身', cue: '膝蓋微彎，背打直，從髖部慢慢起身；頭暈就先停一下。' };
    return { label: '收回雙腳', cue: '雙腳收回站好。' };
  },
  caution: '先諮詢醫師：高血壓、骨質疏鬆；先諮詢：下背或椎間盤有傷；起身要慢，頭暈就停；大腿後側緊，膝蓋可微彎。',
  muscle: '大腿內側、腿後肌群',
  breath: '吸氣拉長背，吐氣從髖部往前彎',
  tip: '雙腳打開，背打直，從髖關節往前傾，不要弓背；不用摸到地板，有拉伸感就好。有疼痛就馬上停。',
  guidance: [
    [0, '雙腳打開；高血壓、骨鬆先諮詢。'],
    [OPEN, '背打直，從髖部往前傾。'],
    [at[1], '背平直，不要弓背。'],
    [at[1] + 10, '有拉伸感就好，不要硬撐。'],
    [at[2], '膝蓋微彎，慢慢起身。'],
    [at[3], '雙腳收回。'],
  ],
});
