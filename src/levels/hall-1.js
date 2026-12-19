// 第 1 關 is the yoga hall itself (the person, 2026-12-12: 「第1關改成瑜伽館，地圖中要走過去，其它關+1」):
// a building on the map; walking in at its door takes her back into the hall (play mode off), like
// the 進入瑜伽館 button. No venue, show or lesson; it never needs to be done, the next level is open.
export default Object.freeze({
  id: 'hall-1', name: '瑜伽館',
  kind: 'hall',
  venue: 'hall',
  core: true,     // in the middle of the town (issue 1220)
});
