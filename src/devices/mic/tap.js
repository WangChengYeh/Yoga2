// Listening where it is no yoga lesson (rule 1b in rules.js). ChengYeh, 2027-01-01: 「中間下方一個麥克風按鈕，預設關閉，壓下去就是收音，講完自動關掉」,
// 「開攝影機&看得到嘴巴 -> 攝影機偵測，沒開攝影機| 看不到嘴巴 -> 按麥克風按鈕」. One press: everything stands still and the microphone opens; the sentence over, it
// shuts at once, before the answer; she answers, and everything goes on from the same second. Pressed again, or a quiet while with nothing said, it goes on too.
/** How long nothing may be said, counted from when the microphone is open (or from the last words); and how long it may take to open. */
export const QUIET_MS = 8000, OPEN_MS = 12000;
/** A sentence begun and not over holds the microphone open this long after its last word (an iPhone's shuts as the mouth does). */
export const HALF_MS = 4000;

/**
 * place: () → is this a place where one presses? free: () → may it be opened (no call)? busy: () → she is thinking of an answer.
 * camera: () → the mouth is in sight and the microphone is wished for: the camera does the listening, and the button is there all the same.
 * begin(): what she says is cut and the conversation begins (everything stands still). nothing(): nothing was said, all goes on.
 */
export function createPressToTalk({ place = () => false, free = () => true, busy = () => false, camera = () => false, begin = () => {}, nothing = () => {}, now = () => performance.now(), quietMs = QUIET_MS, openMs = OPEN_MS } = {}) {
  let listening = false, talking = false, handed = false, since = 0, opened = null, last = -Infinity;
  const half = () => talking && !handed && now() - last < HALF_MS;
  const over = () => { listening = false; nothing(); };
  return {
    get place() { return Boolean(place()); },
    /** Pressed, and the sentence is not over yet: the microphone is to be open. */ get listening() { return listening; },
    /** The sentence is over, and being answered. */ get answering() { return talking && handed && !listening; },
    /** In the middle of a sentence that the mouth began. */ get half() { return half(); },
    /** For the button: '' (not here) | 'off' | 'camera' | 'listening' | 'busy'. */ get state() { return !place() ? '' : listening || half() ? 'listening' : busy() ? 'busy' : camera() ? 'camera' : 'off'; },
    /** → true: open the microphone now. */
    press() {
      if (listening) { over(); return false; }
      if (!place() || !free() || busy()) return false;
      listening = true; handed = false; since = now(); opened = null; begin(); return true;
    },
    /** Something was made out (half a word too): the quiet is counted anew. */ words() { last = now(); if (listening && opened != null) opened = now(); },
    /** The sentence is over and handed on: shut. */ said() { listening = false; handed = true; },
    /** The conversation (createHearing) began or is over. */ heard(on) { talking = Boolean(on); if (!talking) listening = handed = false; },
    /** Each frame. */
    tick({ open = false, refused = false } = {}) {
      if (!listening) return;
      if (open) opened ??= now();
      if (refused || !place() || !free() || (opened == null ? now() - since > openMs : now() - opened > quietMs)) over();
    },
  };
}
