// 瞭望鐵塔 (issue 918, the person, 2026-12-17: 「一個高樓鐵塔，可以瞭望整個城市，教練可以坐電梯上去，四處看」).
export default Object.freeze({
  id: 'tower', name: '瞭望鐵塔',
  hill: true,   // it stands on the hill in the east (coach/roam/hill.js): one goes up by taxi
  venue: 'tower',
  show: 'tower',
});
