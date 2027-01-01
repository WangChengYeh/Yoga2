// Listening where it is no yoga lesson (rule 1b in rules.js). ChengYeh, 2027-01-01: 「中間下方一個麥克風按鈕，預設關閉，壓下去就是收音，講完自動關掉」,
// 「開攝影機&看得到嘴巴 -> 攝影機偵測，沒開攝影機| 看不到嘴巴 -> 按麥克風按鈕」. One press: everything stands still and the microphone opens; the sentence over, it
// shuts at once, before the answer; she answers, and everything goes on from the same second. Pressed again, or a quiet while with nothing said, it goes on too.
/** How long nothing may be said, counted from when the microphone is open (or from the last words); and how long it may take to open. */
export const QUIET_MS = 8000, OPEN_MS = 12000;
/** A sentence begun and not over holds the microphone open this long after its last word (an iPhone's shuts as the mouth does). */
export const HALF_MS = 4000;
/** The finger is off: what was half said may still come in for this long after its last word (the recogniser is behind the voice). */
export const LATE_MS = 1000;

/**
 * Held down it is a whole conversation (ChengYeh, 2027-01-01: 「按著可以一直交談，不用停」): the microphone stays open, each sentence is answered, and nothing goes on
 * before the finger is off and the last answer is said.
 *
 * place: () → is this a place where one presses? free: () → may it be opened (no call)? busy: () → she is thinking of an answer.
 * camera: () → the mouth is in sight and the microphone is wished for: the camera does the listening, and the button is there all the same.
 * begin(): what she says is cut and the conversation begins (everything stands still). nothing(): nothing was said, all goes on. release(): a held one is over: all goes on.
 * hurry(): the sentence that is half said is over soon.
 */
export function createPressToTalk({ place = () => false, free = () => true, busy = () => false, camera = () => false, begin = () => {}, nothing = () => {}, release = () => {}, hurry = () => {}, now = () => performance.now(), quietMs = QUIET_MS, openMs = OPEN_MS } = {}) {
  let listening = false, talking = false, handed = false, held = false, closing = null /* when the finger went off */, since = 0, opened = null, last = -Infinity;
  const half = () => talking && !handed && now() - last < HALF_MS, keeps = () => held || closing != null;
  const over = () => { const kept = keeps(); listening = held = false; closing = null; nothing(); if (kept && !talking) release(); };
  const open = () => { listening = true; since = now(); opened = null; };
  return {
    get place() { return Boolean(place()); },
    /** Pressed, and the sentence is not over yet: the microphone is to be open. */ get listening() { return listening; },
    /** The finger is on it, or what it said last may still come in: everything stands still, whether somebody talks or not. */ get keeps() { return keeps(); },
    get held() { return held; },
    /** The sentence is over, and being answered. */ get answering() { return talking && handed && !listening; },
    /** In the middle of a sentence that the mouth began. */ get half() { return half(); },
    /** For the button: '' (not here) | 'off' | 'camera' | 'listening' | 'held' | 'busy'. */ get state() { return !place() ? '' : held ? 'held' : listening || half() ? 'listening' : busy() ? 'busy' : camera() ? 'camera' : 'off'; },
    /** → true: open the microphone now. */
    press() {
      if (listening) { over(); return false; }
      if (!place() || !free() || busy()) return false;
      open(); handed = false; begin(); return true;
    },
    /** The finger stays on it. → true: it listens. She may be thinking of the last answer: the next sentence waits for it. */
    hold() {
      if (held || !place() || !free()) return held;
      held = true; closing = null; if (!listening) { open(); if (!busy()) { handed = false; begin(); } }
      return true;
    },
    /** The finger is off. */ letGo() { if (!held) return; held = false; if (listening) { closing = now(); hurry(); } },
    /** The page is gone, or the touch was lost with it: at once. */ drop() { if (keeps() || listening) over(); },
    /** Something was made out (half a word too): the quiet is counted anew. */ words() { last = now(); if (listening && opened != null) opened = now(); },
    /** The sentence is over and handed on: shut, but not under the finger. */ said() { handed = true; if (!held) { listening = false; closing = null; } },
    /** The conversation (createHearing) began or is over. */ heard(on) { talking = Boolean(on); handed = false; if (!talking && !keeps()) listening = false; },
    /** Each frame. */
    tick({ open: isOpen = false, refused = false } = {}) {
      if (!listening) return;
      if (isOpen) opened ??= now();
      if (refused || !place() || !free() || (opened == null && now() - since > openMs)) return over();
      if (held) return;
      if (closing != null ? now() - Math.max(closing, last) > LATE_MS : opened != null && now() - opened > quietMs) over();
    },
  };
}
