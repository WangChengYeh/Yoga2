// Listening where it is no yoga lesson (rule 1b in rules.js). ChengYeh, 2027-01-01: 「中間下方一個麥克風按鈕，預設關閉」, 「開攝影機&看得到嘴巴 -> 攝影機偵測，沒開攝影機| 看不到嘴巴 ->
// 按麥克風按鈕」, and on a call: one tap has the microphone on, one tap has it off. On, everything stands still and it is a whole conversation: each sentence is answered, and the next
// needs no tap. Off, what was half said still counts, and after the last answer everything goes on from the same second. Nothing else turns it off but the page or the place left.
/** How long the microphone may take to open. */
export const OPEN_MS = 12000;
/** A sentence begun and not over holds the microphone open this long after its last word (an iPhone's shuts as the mouth does). */
export const HALF_MS = 4000;
/** Turned off: what was half said may still come in for this long after its last word (the recogniser is behind the voice). */
export const LATE_MS = 1000;

/**
 * place: () → is this a place where one presses? free: () → may it be opened (no call)? busy: () → she is thinking of an answer.
 * camera: () → the mouth is in sight and the microphone is wished for: the camera does the listening, and the button is there all the same.
 * begin(): what she says is cut and the conversation begins (everything stands still). nothing(): nothing more was said. release(): off, and nobody talks: all goes on.
 * hurry(): the sentence that is half said is over soon.
 */
export function createPressToTalk({ place = () => false, free = () => true, busy = () => false, camera = () => false, begin = () => {}, nothing = () => {}, release = () => {}, hurry = () => {}, now = () => performance.now(), openMs = OPEN_MS } = {}) {
  let on = false, closing = null /* when it was turned off */, talking = false, handed = false, since = 0, opened = false, last = -Infinity;
  const listening = () => on || closing != null, half = () => talking && !handed && now() - last < HALF_MS;
  const over = () => { on = false; closing = null; nothing(); if (!talking) release(); };
  return {
    get place() { return Boolean(place()); },
    /** The microphone is to be open, and everything stands still, whether somebody talks or not. */ get listening() { return listening(); },
    /** The sentence is over, and being answered. */ get answering() { return talking && handed && !listening(); },
    /** In the middle of a sentence that the mouth began. */ get half() { return half(); },
    /** For the button: '' (not here) | 'off' | 'camera' (the camera listens) | 'hears' (to a sentence that the mouth began) | 'on' | 'busy'. */
    get state() { return !place() ? '' : on ? 'on' : closing == null && half() ? 'hears' : busy() ? 'busy' : camera() ? 'camera' : 'off'; },
    /** On, or off. → true: open the microphone now. She may be thinking of the last answer: the next sentence waits for it. */
    press() {
      if (on) { on = false; closing = now(); hurry(); return false; }
      if (!place() || !free()) return false;
      const was = listening(); on = true; closing = null; if (was) return false;
      since = now(); opened = false; if (!busy()) { handed = false; begin(); } return true;
    },
    /** The page is gone: at once. */ drop() { if (listening()) over(); },
    /** Something was made out, half a word too. */ words() { last = now(); },
    /** A sentence is over and handed on. */ said() { handed = true; closing = null; },
    /** The conversation (createHearing) began or is over. */ heard(begun) { talking = Boolean(begun); handed = false; },
    /** Each frame. */
    tick({ open = false, refused = false } = {}) {
      if (!listening()) return;
      opened ||= open;
      if (refused || !place() || !free() || (!opened && now() - since > openMs) || (closing != null && now() - Math.max(closing, last) > LATE_MS)) over();
    },
  };
}
