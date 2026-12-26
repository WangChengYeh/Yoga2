// 流程層・教練說過什麼、正要說什麼 (docs/REMOTE.md, issue 2477). ChengYeh, 2026-12-26: 「你应该要收到露娜讲什么话或预计讲什么话的资讯吧？…不然的话，AI 怎么有办法预判做事情？」
// What she says is known before she says it: a lesson's cues stand at their seconds, a show's lines at theirs, the taxi comes to its stop in so many
// seconds, and what waits for its turn waits as text. And an AI that wants to go on the moment something happens waits here, not by asking again and again.
import { guidanceAt } from '../coach/lesson/guidance.js?v=0.20.100';
export const AHEAD = 60, SAID = 5; // seconds looked ahead; how many of her last lines are told
export const HAPPENS = Object.freeze({
  speech_end: '教練說完了，也沒有話排著', speech: '教練開始說下一句', arrived: '她走到了，或下車了', lesson: '課程開始、停下、換動作或上完', screen: '到了別的地方、表演開始或結束、問題或選項變了',
});
const round = s => Math.round(s * 10) / 10;

/** The cues of the lesson from now on: [{ in_seconds, text }]. */
export function cuesAhead({ time, speed = 1, playing }, most = AHEAD) {
  const list = []; if (!playing) return list;
  for (let cue = guidanceAt(time); Number.isFinite(cue.until);) { cue = guidanceAt(cue.until); const s = (cue.at - time) / (speed || 1); if (s > most) break; list.push({ in_seconds: round(s), text: cue.text, from: 'lesson' }); }
  return list;
}
/** voice(): the voice panel. show(): [{ in_seconds, text }] of the show that plays. taxi(): { in_seconds, text } or null. talk(): what was said since the AI came. */
export function createRemoteSpeech({ voice, state, inLesson, show = () => [], taxi = () => null, talk = () => [], look = () => ({}), after = (f, ms) => setTimeout(f, ms), clock = () => Date.now(), every = 100 }) {
  const now = () => {
    const v = voice(), s = v?.speech ?? {}, t = taxi(), coming = [...(inLesson() && s.guiding !== false ? cuesAhead(state) : []), ...show().filter(l => l.in_seconds <= AHEAD).map(l => ({ ...l, from: 'show' })), ...(t ? [{ ...t, from: 'taxi' }] : [])].sort((a, b) => a.in_seconds - b.in_seconds);
    return { aloud: Boolean(v?.audible), saying: s.saying ?? null, waiting: s.waiting ?? [], coming, just_said: talk().filter(m => m.who === 'coach').slice(-SAID).map(m => ({ seconds_ago: round((clock() - m.at) / 1000), text: m.text })) };
  };
  // What each of them is as it stands: it has happened when this has changed (speech_end, arrived: when it has come to be so).
  const marks = { speech: () => String(talk().filter(m => m.who === 'coach').at(-1)?.at ?? ''), lesson: () => JSON.stringify(look().lesson ?? null), screen: () => JSON.stringify(look().screen ?? null) };
  const is = { speech_end: () => { const s = voice()?.speech ?? {}; return !s.saying && !(s.waiting?.length); }, arrived: () => !look().moving };
  return {
    now,
    /** → { happened, waited, …now() }: as soon as it has, or after so many seconds. */
    wait(what, seconds) {
      const began = clock(), was = marks[what]?.(), over = () => (marks[what] ? marks[what]() !== was : is[what]());
      return new Promise(done => { const step = () => { const happened = over(); if (happened || clock() - began >= seconds * 1000) return done({ happened, waited: round((clock() - began) / 1000), ...now() }); after(step, every); }; step(); });
    },
  };
}
