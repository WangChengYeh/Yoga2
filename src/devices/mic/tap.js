// A tap on the microphone while a song plays on a phone whose open microphone silences it (an iPhone, rule 1's exception in rules.js).
// With no mouth in sight nothing can be heard there, so the person says so by hand: the song stops (the one pause of a conversation,
// 'hearing'), the microphone opens, and after the answer, or a quiet while with nothing said, it all goes on from the same second.
import { HEARING } from './rules.js?v=0.21.19';

/** How long nothing may be said, counted from when the microphone is open; and how long it may take to open. */
export const QUIET_MS = 8000, OPEN_MS = 12000;

export function createTapToListen({ can = () => false, hold = () => {}, release = () => {}, now = () => performance.now(), quietMs = QUIET_MS, openMs = OPEN_MS } = {}) {
  let listening = false, talking = false, since = 0, opened = null;
  const over = () => { listening = false; if (!talking) release(HEARING); };
  return {
    /** Would a tap stop a song to listen now? */ can: () => Boolean(can()),
    /** It was tapped, and nothing was said and answered yet. */ get listening() { return listening; },
    /** For the button: '' | 'can' | 'listening'. */ get state() { return !can() ? '' : listening ? 'listening' : 'can'; },
    start() { if (listening || talking || !can()) return false; listening = true; since = now(); opened = null; hold(HEARING); return true; },
    /** Tapped again with nothing said: the song goes on. While somebody talks or is answered a tap changes nothing. */
    stop() { if (!listening || talking) return false; over(); return true; },
    /** The conversation (createHearing) began or is over; its own release lets the song go on. */
    heard(on) { talking = Boolean(on); if (!talking) listening = false; },
    /** Each frame. */
    tick({ open = false, refused = false } = {}) {
      if (!listening || talking) return;
      if (open) opened ??= now();
      if (refused || !can() || (opened == null ? now() - since > openMs : now() - opened > quietMs)) over();
    },
  };
}
