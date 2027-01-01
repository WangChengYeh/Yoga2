// 定點 (docs/RULES.md 「基本檢查」; ChengYeh, 2027-01-01: 「外型在哪個動作需要檢查是 MV 要 MV 訂，是瑜伽需要瑜伽訂」): the moments of a show where how every coach
// looks is checked, as [[name, second], …] in the order they come. A show's own choreography says them: each pose it names, the first time she is in it.
// The one checker (tests/looks.test.js) reads `keyPoses` of every show and every song, and the lessons' own `checkAt`.
const STEP = .05;
/** keys: the show's own, { t, pose } or [t, pose]; seconds: how long it plays; timeOf: the second of it → the time its keys are written in (its cuts, its slow motion). */
export function keyPosesOf(keys, seconds, timeOf = (s) => s) {
  const list = [], seen = new Set(), all = keys.map((k) => (Array.isArray(k) ? k : [k.t, k.pose])).sort((a, b) => a[0] - b[0]), last = (n) => Math.round(Math.min(n * STEP, seconds - .02) * 100) / 100; let n = 0;
  for (const [t, pose] of all) {
    if (seen.has(pose)) continue; while (last(n) < seconds - .02 && timeOf(last(n)) < t - 1e-6) n++;
    if (Math.abs(timeOf(last(n)) - t) > STEP * 1.5) continue; // cut out of the show here: it may come again
    seen.add(pose); list.push([pose, last(n)]);
  }
  return list;
}
