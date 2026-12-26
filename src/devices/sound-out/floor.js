// Who has the phone's sound now: her voice or the music (the person, 2026-12-17: 「一堆沒聲音，音樂跟語音現在是同一個
// module?」). An iPhone gives its sound to one of them at a time, and whichever starts takes it from the other. The only
// place that decides; music.js, cheer.js, wish.js and every tap ask here, speaker.js asks how long to wait.
//   1. Nothing wants music: its clock is left alone, however the phone has stopped it. (Five places used to start it
//      again, also in a play that has no music, each time at the cost of a sentence: issues 768, 775, 783, 784.)
//   2. She goes first: the music comes back QUIET ms after her last word, and not between two lines of a story (expect).
//   3. For SETTLE ms after it came back a sentence waits (settles): begun then, it had no sound and no end.
//   4. Started again, and still stopped: again, AGAIN ms later, as long as it is wanted (issue 2526: a phone call had stopped it, one start during the call
//      did nothing, and no music came for the rest of the visit). Every RENEW-th time with a new clock, where the page may make one without a tap.
const QUIET = 400, LOOK = 100, SETTLE = 800, AGAIN = [1000, 2000, 4000], RENEW = 3, HERS = 6000, STARTS = 1500;

export function createFloor({ talking = () => false, now = () => globalThis.performance.now(), onRuntime = () => {} } = {}) {
  let music = null, later = null, again = null, tries = 0, quietFrom = 0, woke = null, more = 0; const wants = new Set();
  const hers = () => Boolean(talking()) || now() < more, wanted = () => [...wants].some(w => w());
  const stopped = () => Boolean(music) && music.state() !== 'running' && music.state() !== 'closed';
  // Whether that start has done it. The retries are no new claim on the phone's sound: a sentence does not wait for them (settles).
  function check() {
    clearTimeout(again); again = setTimeout(() => { again = null; if (!stopped() || !wanted()) { tries = 0; return; } tries++; if (hers()) { quietFrom = now(); return check(); } if (now() - quietFrom < QUIET) return check(); if (tries % RENEW === 0) music.renew?.(); onRuntime('sound', { phase: 'resume', code: `again:${music.state()}` }); music.start(); check(); }, AGAIN[Math.min(tries, AGAIN.length - 1)]);
    again.unref?.();
  }
  function look() {
    later = setTimeout(() => {
      later = null; if (!stopped() || !wanted()) return;
      if (hers()) quietFrom = now();
      if (now() - quietFrom < QUIET) return look();
      woke = now(); onRuntime('sound', { phase: 'resume', code: music.state() }); music.start(); check();
    }, LOOK);
    later.unref?.();
  }
  return {
    /** The music's clock: { state(), start(), renew?() } (music.js has it). */
    clock(of) { music = of; },
    /** One that may want music, asked when it matters: () → boolean. */
    wants(fn) { wants.add(fn); },
    get wanted() { return wanted(); },
    get hers() { return hers(); },
    /** The music may come back now, if any is wanted: as soon as she is quiet. */
    wake() { if (later || !stopped() || !wanted()) return; clearTimeout(again); again = null; quietFrom = now(); look(); },
    /** A tap, key or click (issue 1406, the iPhone app: 「沙灘排球沒有聲音」): an iPhone that stopped the page's sound (the microphone
     *  coming on interrupts it) starts it again only within a tap, and wake() starts it a moment later, outside the tap, where it
     *  stayed suspended for good. So the tap starts it now, if music is wanted and she is quiet; while she speaks it waits as wake(). */
    tap() { if (!stopped() || !wanted()) return; if (hers()) return this.wake(); if (later) { clearTimeout(later); later = null; } woke = now(); onRuntime('sound', { phase: 'resume', code: `tap:${music.state()}` }); music.start(); check(); },
    /** Asked for by somebody who hears nothing (issue 2532): started anew although the clock may say it runs, with a new clock where the page may make one. She is
     *  not cut off: it waits for her, HERS ms at most. → 'none' (nothing wants music now), 'playing', 'waiting' (she still speaks) or 'stopped' (it goes on trying). */
    async restart() {
      if (!music || !wanted()) return 'none';
      const wait = ms => new Promise(ok => setTimeout(ok, ms)); for (let t = 0; hers() && t < HERS; t += LOOK) await wait(LOOK);
      if (hers()) { this.wake(); return 'waiting'; }
      woke = now(); onRuntime('sound', { phase: 'resume', code: `asked:${music.state()}` }); music.renew?.(); music.start(); check();
      for (let t = 0; stopped() && t < STARTS; t += LOOK) await wait(LOOK);
      return stopped() || music.state() === 'closed' ? 'stopped' : 'playing';
    },
    /** More of her lines are coming within ms: the pause between two is no quiet moment. */
    expect(ms = 1200) { more = now() + ms; },
    /** So many ms a sentence waits, because the music has just come back. */
    get settles() { return woke == null ? 0 : Math.max(0, SETTLE - (now() - woke)); },
    get diagnostics() { return { wanted: wanted(), hers: hers(), waiting: Boolean(later), music: music ? music.state() : 'none' }; },
  };
}
