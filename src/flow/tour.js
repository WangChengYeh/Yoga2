// 流程層・Tour (docs/MODULES.md): the menu's walk through every level by itself (the person, 2026-12-15: 「把demo 改成tour,
// tour 從第一關開始」). The levels' flow (play-levels.js) does the walking; this says where to next and when.
/**
 * Tour: every level once, in order, from 第 1 關. 第 1 關 is the yoga hall: she walks to its door and goes in, and
 * teaches its whole course from the start (issue 1382: 「Tour 的第一關瑜伽課只有第一段沒完整」; flow/level-course.js),
 * then out to the map. Every other level: she walks to its
 * door, the show plays, she teaches its lesson, and on to the next. After the last one: back to the map, and it ends.
 * It stops when the person leaves a level or the map themselves, or sends her anywhere (play-levels.js sent()), or calls stopTour(). Resolves to
 * { walked, of, stopped }. Timing knobs for tests: enterMs (to reach a level), levelMs (show + lesson; the hall's course), pauseMs.
 * levels() → the levels to walk; at() → the flow's state; taught() → the course in the hall is done; go(number) → what the coach says back; inTown() → she is
 * outside, toTown(): out to the map; leaving(): she is on her way out of a level (way-out.js): Tour and Yoga wait for that; a level of a show that asks plays itself (level-game.js, on).
 */
/**
 * Full Class (yoga() here; the name, issue 2536: Yoga is the app's own) (issue 1389, named Yoga in issue 1394 「純瑜伽 -> yoga」; issue 1389: 「Tour 是這樣闖關，還有純瑜伽，就是一直都是第一關，有每堂瑜伽課」): she stays in the yoga hall (第 1 關) and
 * teaches every course there, whole, one after the other (courses(): in the courses' order), no town between. It stops when the
 * person goes out to the town or stops it. yoga() resolves to { taught, of, stopped }; teach(course): that course from its start; still():
 * the lesson on now stands, so that which course is next is not said over its words.
 */
/**
 * MV (playMv(); the person, 2026-12-31: 「甚至我要一个完全 MV 的」, beside the Tour and the Full Class): straight into the place whose show has the songs
 * (stage(): the level with mv: true), no walk and no door, and one song after another, round and round; nothing is taught and nothing is asked. goIn(id, still):
 * into it from wherever she is. It has no end of its own: it is over when she leaves (回地圖, 「去第 N 關」) or it is stopped. → { walked, of, stopped }.
 */
export function createTour({ levels, at, go, inTown, toTown, leaving = () => false, taught = () => true, courses = () => [], teach = () => {}, still = () => {}, playing = () => false, pace = () => 1, lasts = () => 0, stage = () => null, goIn = () => {}, dispatch, say, speaking, onRuntime, changed = () => {} }) {
  let on = false, kind = 'tour' /* or 'yoga', 'mv': which of the three is on */, run = 0, resting = false, held = false, now = null /* Full Class: which course of how many */;
  const at1 = (n, of) => { now = n ? `第 ${n}／${of} 堂` : null; changed(); };
  // How long something may take is counted in time that runs. pace(): how fast it does now: 0 while everything is paused, a lesson
  // stands still or the phone is away; a lesson's own speed in one, so that a course at 慢 4 倍 has the same limit (lasts(): how
  // long the course is, in ms at 1 倍); else 1. One look counts at most a second: a page that was asleep wakes with hours on the clock.
  const waiter = (alive, sleep) => async (ok, most) => {
    const ms = () => (typeof most === 'function' ? most() : most);
    for (let used = 0, last = performance.now(); alive() && !ok() && used < ms();) { await sleep(250); const at = performance.now(); used += Math.min(1000, at - last) * pace(); last = at; }
    return alive() && ok();
  };
  // Between two of them: her rest and what is being said, the person's question and its answer too. 「暫停」 said here keeps her here (wait())
  // until 「繼續」 (goOn()), or until the person does something themselves: here() is no longer so.
  async function rest(ms, { until, alive, sleep, here }) {
    resting = true; held = false; await sleep(ms);
    for (let again = true; again;) { await until(() => !speaking(), 30000); again = held; while (held && alive() && here()) await sleep(250); again &&= alive() && here(); }
    resting = held = false;
  }
  // A course in the hall to its end, and her rest after it (pauseMs, then the end of what she says). Out in the town before it is
  // done: the person left it; once it is done that is no leaving. Begun again in the rest (再練一次, 「再一次」, a movement picked):
  // the person practises on, so to its end once more. → null: done; else why not.
  async function toItsEnd(id, { until, alive, sleep, limit, pauseMs }) {
    do {
      if (!await until(() => taught() || inTown(), limit) || !taught()) return !alive() ? 'stopped' : inTown() ? 'left' : `timeout ${id}`;
      await rest(pauseMs, { until, alive, sleep, here: () => taught() && !inTown() });
      if (!alive()) return 'stopped'; // 停止 while she rests: no further
    } while (!taught() && !inTown());
    return null;
  }
  // Into the yoga hall, the one way for the Tour and Yoga: out of a level to the map first (from a show or a level's
  // page, issue: Yoga pressed in the Cosplay 館 began the courses there), then she walks to its door and goes in.
  async function intoHall(l, until, enterMs) {
    if (at().phase !== 'map') { dispatch({ type: 'map', by: 'tour' }); if (!await until(() => at().phase === 'map', enterMs)) return 'map'; }
    // Still in the hall (the app's own level-1 check ends there; iPhone --rounds, 0.19.126): out first, and seen out, so the
    // door's 'she is in' is not read before she has left, nor her walk to it as the person leaving.
    if (!inTown()) { toTown(); if (!await until(() => inTown(), enterMs)) return 'town'; }
    const said = go(l.number);
    if (said) say(said);
    return await until(() => at().phase === 'map' && !inTown(), enterMs) ? null : `enter ${l.id}`;
  }
  return {
    async walk({ enterMs = 120000, levelMs = 15 * 60000, pauseMs = 1500, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
      const my = ++run, alive = () => my === run, list = levels(), limit = () => levelMs + lasts();
      const until = waiter(alive, sleep);
      on = true; kind = 'tour'; onRuntime('tour', { phase: 'start', code: String(list.length) });
      let walked = 0, stopped = null; await until(() => !leaving(), enterMs); if (!alive()) stopped = 'stopped';
      for (const l of stopped ? [] : list) {
        if (l.kind === 'hall') {
          // Into the hall: from the map she walks to its door; already in the hall she goes out and back in.
          const missed = await intoHall(l, until, enterMs);
          if (missed) { stopped = alive() ? missed : 'stopped'; break; }
          // Its whole course; out once it is done is no leaving: the Tour goes on (「Tour 第一關結束就停下來！」).
          stopped = await toItsEnd(l.id, { until, alive, sleep, limit, pauseMs }); if (stopped) break;
          walked += 1;
          toTown();   // out to the map, on to 第 2 關
          continue;
        }
        const said = go(l.number);
        if (said) say(said);
        if (!await until(() => at().level === l.id && at().phase !== 'map', enterMs)) { stopped = alive() ? `enter ${l.id}` : 'stopped'; break; }
        // 'map' while waiting: the person left the level.
        if (!await until(() => at().phase === 'result' || at().phase === 'map', limit) || at().phase !== 'result') { stopped = alive() ? (at().phase === 'map' ? 'left' : `timeout ${l.id}`) : 'stopped'; break; }
        walked += 1;
        await rest(pauseMs, { until, alive, sleep, here: () => at().phase === 'result' });
        if (!alive()) { stopped = 'stopped'; break; }
        if (l !== list.at(-1) && at().phase !== 'result') { stopped = 'left'; break; } // 回地圖 on the page of this level done
      }
      const mine = alive();
      // After the last level: out to the map, unless the person has already gone on from its page.
      if (mine) { run++; on = false; if (!stopped) { if (at().phase === 'result') dispatch({ type: 'map', by: 'tour' }); say(`Tour 結束，${walked} 關都走過了。`); } } // stopped, and another one begun meanwhile: `on` is that one's
      onRuntime('tour', { phase: stopped ? 'stopped' : 'done', code: stopped || String(walked) });
      return { walked, of: list.length, stopped };
    },
    async yoga({ enterMs = 120000, levelMs = 15 * 60000, pauseMs = 1500, sayMs = 800 /* a phone's voice has begun by then */, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
      const my = ++run, alive = () => my === run, list = courses(), limit = () => levelMs + lasts();
      const until = waiter(alive, sleep);
      on = true; kind = 'yoga'; onRuntime('tour', { phase: 'yoga-start', code: String(list.length) });
      let done = 0, stopped = null, whole = false; await until(() => !leaving(), enterMs); if (!alive()) stopped = 'stopped';
      // In a level (a show, the Cosplay 館…): to the hall first; in the town or the hall she goes in at once (teach).
      const hall = levels().find(l => l.kind === 'hall');
      if (!stopped && hall && at().phase !== 'map') { const missed = await intoHall(hall, until, enterMs); if (missed) stopped = alive() ? missed : 'stopped'; }
      for (const c of stopped ? [] : list) {
        // Which course, to its end; then the course, whose first words name its first movement.
        at1(done + 1, list.length); still(); say(`Full Class，第 ${done + 1} 堂：${c.name}。`); await rest(sayMs, { until, alive, sleep, here: () => !playing() }); if (!alive()) { stopped = 'stopped'; break; }
        const words = list[done + 1] ? `第 ${done + 1} 堂完成，下一堂：${list[done + 1].name}。` : `${list.length} 堂都上完了，休息一下。`; teach(c, () => (alive() || whole ? words : null)); // stopped: the course is one by itself again, nothing comes after it
        stopped = await toItsEnd(c.id, { until, alive, sleep, limit, pauseMs }); if (stopped) break;
        done += 1;
        if (c !== list.at(-1) && inTown()) { stopped = 'left'; break; }
      }
      if (alive()) { whole = !stopped; run++; on = false; if (!stopped) say(`Full Class 結束，${done} 堂課都上完了，辛苦了！`); }
      if (my === run || !on) at1(0); onRuntime('tour', { phase: stopped ? 'yoga-stopped' : 'yoga-done', code: stopped || String(done) });
      return { taught: done, of: list.length, stopped };
    },
    async playMv({ enterMs = 120000, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
      const my = ++run, alive = () => my === run, until = waiter(alive, sleep), place = stage(), there = () => at().level === place?.id && at().phase === 'show';
      on = true; kind = 'mv'; onRuntime('tour', { phase: 'mv-start', code: place?.id || 'none' });
      let stopped = place ? null : 'none', began = false; await until(() => !leaving(), enterMs);
      if (alive() && place && there()) dispatch({ type: 'replay', by: 'tour' }); // at the party already: the MV begins where she stands
      else if (alive() && place) {
        if (at().phase !== 'map') { dispatch({ type: 'map', by: 'tour' }); await until(() => at().phase === 'map' && !leaving(), enterMs); }
        if (alive()) await goIn(place.id, alive);
      }
      if (alive() && place) { began = await until(there, enterMs); if (alive() && !began) stopped = 'timeout mv'; }
      if (began) await until(() => !there(), Infinity);
      if (alive()) { run++; on = false; stopped ||= 'left'; } else stopped = 'stopped';
      onRuntime('tour', { phase: 'mv-stopped', code: stopped });
      return { walked: Number(began), of: 1, stopped };
    },
    /** At once: the run that was on finds out when it wakes, and does nothing further. */
    stop() { if (!on) return false; run++; on = false; return true; },
    /** 「暫停」 between two courses or levels: she waits there. → false: nothing to wait between now. 「繼續」: goOn(). */
    wait() { if (!on || !resting) return false; held = true; return true; },
    goOn() { const was = on && (held || resting); held = false; /* resting: the next course is coming by itself, 「開始」 is a yes to it */ return was; },
    get on() { return on; }, /** Which of the three is on. */ get mode() { return on ? { tour: 'Tour', yoga: 'Full Class', mv: 'MV' }[kind] : ''; }, /** The MV mode is on. */ get mv() { return on && kind === 'mv'; }, /** 「第 3／10 堂」 while a Full Class is on; else null. */ get now() { return on ? now : null; },
  };
}
