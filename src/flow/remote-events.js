// 流程層・畫面換了，照 MCP 的標準告訴 AI (docs/REMOTE.md, issue 2477): the Events extension (io.modelcontextprotocol/events, SEP-3415), by polling: the AI's app asks
// every few seconds what is new, from where it was (its cursor), and is told only what happened. Kept in the page, the last KEPT of them; a page loaded again
// (another course) begins anew and says so (truncated). Pushing over an open line would need the native servers and the host too: not here yet.
export const KEPT = 100, NEXT_MS = 3000, FAR_MS = 15000 /* through a relay: every 3 s for three events was 3,600 calls an hour, more than its free plans have (#2808) */, MOST = 50;
const object = properties => ({ type: 'object', properties }), text = { type: 'string' };
export const EVENTS = Object.freeze([
  { name: 'screen.changed', description: '畫面換了：到了別的地方或別的關卡、開始或結束表演、換了教練、畫面下面的問題或選項變了。內容有整個畫面的文字說明。', delivery: ['poll'], inputSchema: object({}), payloadSchema: object({ place: text, phase: text, coach: text, question: text, options: { type: 'array', items: text }, screen: text }) },
  { name: 'lesson.changed', description: '課程開始、停下、換了動作或上完了。', delivery: ['poll'], inputSchema: object({}), payloadSchema: object({ playing: { type: 'boolean' }, course: text, number: { type: 'integer' }, name: text, seconds: { type: 'number' }, finished: { type: 'boolean' } }) },
  { name: 'coach.speech', description: '教練開始說一句話。內容有這一句、排著的、接下來一分鐘預計要說的（各還有幾秒）和剛說過的。', delivery: ['poll'], inputSchema: object({}), payloadSchema: object({ saying: { type: ['string', 'null'] }, waiting: { type: 'array', items: text }, coming: { type: 'array', items: object({ in_seconds: { type: 'number' }, text, from: text }) } }) },
]);

/** now(): { screen: { place, phase, coach, question, options, screen }, lesson: {…} | null }, as it is. look(): asked every second or two while an AI may come in. */
export function createRemoteEvents({ now, clock = () => Date.now(), epoch = Math.random().toString(36).slice(2, 8) }) {
  const kept = []; let count = 0, was = null;
  const key = s => ({ 'screen.changed': JSON.stringify([s.screen.place, s.screen.phase, s.screen.coach, s.screen.question, s.screen.options]), 'lesson.changed': JSON.stringify(s.lesson && [s.lesson.playing, s.lesson.course, s.lesson.number, s.lesson.finished]), 'coach.speech': s.speech?.saying ?? '' });
  const cursor = n => `${epoch}.${n}`, fail = (code, message, data) => ({ error: { code, message, ...(data ? { data } : {}) } });
  return {
    look() {
      const s = now(), k = key(s), first = was === null, old = was; was = k; if (first) return;
      for (const { name } of EVENTS) if (k[name] !== old[name] && (name !== 'coach.speech' || k[name])) { const data = name === 'coach.speech' ? s.speech : name === 'screen.changed' ? s.screen : s.lesson ?? { playing: false, finished: false }; kept.push({ n: ++count, event: { eventId: `${epoch}-${count}`, name, timestamp: new Date(clock()).toISOString(), data } }); if (kept.length > KEPT) kept.shift(); }
    },
    list: () => ({ events: EVENTS }),
    poll({ name, arguments: args = {}, cursor: from = null, maxAgeMs, maxEvents } = {}, { relay = false } = {}) {
      const nextPollMs = relay ? FAR_MS : NEXT_MS;
      if (!EVENTS.some(e => e.name === name)) return fail(-32023, 'NotFound', { kind: 'event' });
      if (args === null || typeof args !== 'object' || Object.keys(args).length || (from !== null && typeof from !== 'string') || [maxAgeMs, maxEvents].some(v => v !== undefined && !(Number.isInteger(v) && v > 0))) return fail(-32602, 'Invalid params');
      this.look(); if (from === null) return { result: { events: [], cursor: cursor(count), truncated: false, hasMore: false, nextPollMs } };
      const [whose, at] = from.split('.'), n = Number(at), known = whose === epoch && Number.isInteger(n) && n >= 0 && n <= count; if (!known) return { result: { events: [], cursor: cursor(count), truncated: true, hasMore: false, nextPollMs } };
      const old = maxAgeMs === undefined ? -Infinity : clock() - maxAgeMs, after = kept.filter(e => e.n > n), fresh = after.filter(e => Date.parse(e.event.timestamp) >= old), mine = fresh.filter(e => e.event.name === name), most = Math.min(MOST, maxEvents ?? MOST), some = mine.slice(0, most), more = mine.length > some.length;
      return { result: { events: some.map(e => e.event), cursor: cursor(more ? some.at(-1).n : count), truncated: count - n > after.length || fresh.length < after.length, hasMore: more, nextPollMs } };
    },
  };
}
