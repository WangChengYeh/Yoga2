// Tests make no sound (ChengYeh, 2026-12-24: 「測試都太吵了」; docs/RULES.md 「工作方式」 9). Run in the page of an app or a
// phone's browser, where Chrome's --mute-audio does not reach: everything the page plays goes out at volume 0. It still
// plays: its clock runs and its end comes, so a test can tell a show with its music from one without.
// The phone's media volume at 0 (scripts/android-volume.sh) is not enough: while the app listens, the coach's voice is
// call audio, which has its own volume.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** All three ways out: media elements (volume, not muted: a muted one may start where a heard one is refused), Web Audio
 *  (one gain in front of the speakers) and the coach's voice. Once per page; safe to run again.
 *  In the Android app the page has no speechSynthesis yet when this runs, nor the app's bridge under it: the app's own
 *  (tts-shim.js) is put there after it, and her voice was heard at night in tests called silent (ChengYeh, 2026-12-25). So the
 *  one put there later is made silent as it is put. */
export const SILENT_PAGE = `if(!window.__yoga2Silent){window.__yoga2Silent=true;
  const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){this.muted=false;this.volume=0;return p.call(this);};
  const c=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d,...r){if(typeof AudioDestinationNode!=='undefined'&&d instanceof AudioDestinationNode){const x=d.context;if(!x.__quiet){const g=x.createGain();g.gain.value=0;c.call(g,d);x.__quiet=g;}return c.call(this,x.__quiet,...r);}return c.call(this,d,...r);};
  const hush=s=>{if(s&&!s.__quiet){s.__quiet=true;const o=s.speak.bind(s);s.speak=u=>{u.volume=0;return o(u);};}};hush(window.speechSynthesis);
  const d=Object.defineProperty;Object.defineProperty=function(o,k,v){if(o===window&&k==='speechSynthesis')hush(v?.value);return d.call(this,o,k,v);};}`;
/** A test that must be heard runs only 9:00 to 24:00 in Taipei (ChengYeh, 2026-12-24: 「聲音測試不能在晚上做，可以白天做！」;
 *  2026-12-25: 「晚上十二点到早上九点，的测试不准出声。其他都可以」), whatever the clock of the computer is set to. The one place that says when: the shell scripts ask here. */
export const DAY = { from: 9, to: 24 };
export const mayBeHeard = (now = new Date()) => { const hour = (now.getUTCHours() + 8) % 24; return hour >= DAY.from && hour < DAY.to; };
/** The night is taken to begin this much early: a sound begun, or a step that holds node up (`say`, at most 15 s), ends before it. */
export const EARLY_MS = 30000;
export const maySound = (now = new Date()) => mayBeHeard(now) && mayBeHeard(new Date(+now + EARLY_MS));
/** A run begun by day ends when the night comes, whatever it is doing (23:50 and a lesson of 20 minutes): asked every second,
 *  stop() once. It does not keep node running. */
export function endAtNight(stop, { now = () => new Date(), every = 1000 } = {}) {
  const timer = setInterval(() => { if (maySound(now())) return; clearInterval(timer); stop(); }, every); timer.unref?.();
  return () => clearInterval(timer);
}
/** What stops everything a page plays: her voice (in the Android app the phone speaks it, not the page), then the page itself. */
export const STOP_PAGE = "try{window.speechSynthesis?.cancel()}catch{} setTimeout(()=>{location.href='about:blank'},50);";
export const NIGHT = `Not run: it plays out loud, and that is only for ${DAY.from}:00 to ${DAY.to}:00 in Taipei (docs/RULES.md 9).`;
// `node scripts/silent-page.mjs`: ends with 0 by day; at night says why not, and ends with 3. The real path of both: in a folder with
// a space or behind a link the two were never the same, nothing was asked, and it ended with 0, as by day.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url) && !maySound()) { console.error(NIGHT); process.exit(3); }
