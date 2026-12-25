// What the random person does next: from what is to be seen now, by chance (the same seed, the same dice).
/** 0…1 numbers from a seed (mulberry32). */
export function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Never pressed: they send a report to the server, download gigabytes or a file, or hand over to another program.
export const NEVER = /^(report-|screen-shot|local-ai-|audio-copy|pack-|task-|coach-reset|app-version|report-dismiss|voice-reply-report)/; // the last: two taps, and what she said is a public issue (issue 2423)
const WEIGHT = { kitten: 4, level: 3, chapter: 2, 'taxi-stop': 3, button: 2, select: 1, turn: 2, zoom: 1, say: 1.5, watch: 2, nothing: .7 };
// What happens to a phone now and then: rare, so that most of a walk is an ordinary one.
const EVENTS = { memory: .25, slow: .25, reload: .2 };
export const SAYS = ['去第二關', '去健身房', '帶我去沙灘', '下一關', '回地圖', '回瑜伽館', '跳舞', '坐計程車', '跳三下', '向左轉', '往前走兩公尺', '太快了我跟不上', '我累了想休息一下', '好了我們繼續吧', '暫停', '我想從旁邊看教練', '你好', '嗯', '今天天氣真好'];

/** seen: [{ kind, name, … }] (look.js). picked: Map name → how often already: what was done often is less likely, so a walk gets around. */
export function choose(seen, roll, picked = new Map()) {
  const always = ['turn', 'zoom', 'say', 'watch', 'nothing', 'memory', 'slow', 'reload'].map(kind => ({ kind, name: kind }));
  const options = [...seen.filter(o => !(o.kind === 'button' && NEVER.test(o.id || ''))), ...always];
  const weigh = o => (WEIGHT[o.kind] ?? EVENTS[o.kind] ?? 1) / (1 + (always.includes(o) ? 0 : picked.get(`${o.kind}:${o.name}`) || 0));
  let at = roll() * options.reduce((sum, o) => sum + weigh(o), 0), chosen = options.at(-1);
  for (const o of options) { at -= weigh(o); if (at < 0) { chosen = o; break; } }
  const key = `${chosen.kind}:${chosen.name}`; picked.set(key, (picked.get(key) || 0) + 1);
  return chosen.kind === 'say' ? { ...chosen, name: SAYS[Math.floor(roll() * SAYS.length)] } : chosen;
}
