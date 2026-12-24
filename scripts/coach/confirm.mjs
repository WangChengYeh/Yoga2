// #2116: the rear close-up includes the bun, the hairline and the skin below it.
// box: x, y, width, height on confirm.jpg. metres: how much of the coach fits the height.
export const CONFIRM_SIZE = [1200, 3700];
export const CONFIRM = [
  { name: '正面全身', of: 'body', deg: 0, metres: 1.95, box: [0, 0, 600, 1040] },
  { name: '背面全身', of: 'body', deg: 180, metres: 1.95, box: [600, 0, 600, 1040] },
  { name: '特寫正面', of: 'head', deg: 0, metres: .42, box: [0, 1040, 1200, 960] },
  { name: '特寫側面', of: 'head', deg: 90, metres: .42, box: [0, 2000, 600, 740] },
  { name: '特寫45度', of: 'head', deg: 45, metres: .42, box: [600, 2000, 600, 740] },
  { name: '特寫背面', of: 'head', deg: 180, metres: .42, box: [0, 2740, 1200, 960] },
];
