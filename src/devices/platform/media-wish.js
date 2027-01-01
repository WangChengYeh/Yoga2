// Three things, kept apart for every device (the person, 2026-12-15: 「麥克風、聲音輸出、相機輸入、人要求的、對應要系統
// 權限，跟內部要不要聲音輸出、要不要影像輸入，是兩件事」; issue 219 before it: 「把人要不要開啟、app 有沒有開啟, 兩者分開」):
//   wish    what the person asked for with the button. Saved. Only the person changes it.
//   system  what the system has given: the permission, and whether the device is open now.
//   need    whether the program has a use for it at this moment (default: yes).
// A device is open when all three say so. The button shows the wish, and a mark when the system has not given
// the permission; the program not needing it for a while changes nothing the person sees.
// - The app opened the first time (nothing saved yet) asks for both at once, with the system's own question (ChengYeh, 2026-12-27, issue 2774: 「第一次打開時就問同不同意，
//   不同意就關著，顯示禁止，點禁止的時候才在問一次」; from 2026-12-21 till then it waited for the first 「開始帶練」). Said once, it is saved.
// - Refused, the wish is off: the button is crossed out, and nothing asks again but a press of that button (flow/default-media.js answers).
// - The camera's wish and the microphone's are two (ChengYeh, 2027-01-01: 「看不到嘴巴，就只靠mic」): each button turns its own, and what is said
//   is heard with the camera off too (devices/mic/rules.js, rule 2).
// Pure: what to do now. `denied`: refused just now, do not ask again until asked to (`retry`).
export function mediaActions({ wish, micWish = wish, visible = true, holdMic = false, need = {}, retry = false, camera = {}, mic = {} }) {
  const out = [], needCamera = need.camera !== false, needMic = need.mic !== false && !holdMic;
  if (!wish && (camera.open || camera.busy)) out.push('camera-stop');
  if (!micWish && (mic.open || mic.busy)) out.push('mic-stop');
  if (!visible) return out; // the system's: back in front, the next check opens them
  if (!wish) { /* shut */ } else if (!needCamera) { if (camera.open) out.push('camera-stop'); }
  else if (!camera.open && !camera.busy && !camera.unsupported && (!camera.denied || retry)) out.push('camera-start');
  if (!micWish) { /* shut */ } else if (need.mic === false) { if (mic.open) out.push('mic-stop'); }
  else if (needMic && !mic.open && !mic.busy && !mic.unsupported && (!mic.denied || retry)) out.push('mic-start');
  return out;
}
/** What a device's button shows: 'off' (crossed out: not wished, or refused; it is shut), 'blocked' (wanted, and it does not open), 'on'. */
export function deviceLook({ wish, open = false, refused = false, denied = false, unsupported = false }) {
  if (!wish || (refused && !open)) return 'off';
  if (unsupported) return 'blocked';
  return open ? 'on' : denied ? 'blocked' : 'on';
}

// Sound output is the person's second decision, with the same logic (issue 219, the person:
// 「有兩個決定要人下，輸出聲音，要不要輸入(camera + 麥克風)，一樣的邏輯」).
// - Off: every sound stops (her voice, show music, cheer music) and the app does not start one.
// - On: the app keeps the sound working: back in front, or a check every few seconds, a sound
//   clock the system suspended (iPhone, in the background) is resumed; one that needs a tap waits
//   for the next tap anywhere. Nothing turns this wish off but the person: output has no permission
//   to refuse, and the phone's silent switch is the system's mute, not the person's wish.
// - On does not mean every sound plays: 「教練語音回覆」 and 「帶練語音」 still choose which ones.
export function soundActions({ wish, visible = true, applied = null, cheer = 'none' }) {
  if (!wish) return applied === false ? [] : ['silence'];
  const out = applied === true ? [] : ['unmute'];
  if (visible && (cheer === 'suspended' || cheer === 'interrupted')) out.push('cheer-resume');
  return out;
}

const KEY = 'yoga2.media.wish.v1';
export const MIC_KEY = 'yoga2.mic.wish.v1'; // issue 1428: the microphone's own
/** Written once the microphone's wish is its own: one that was shut only because the camera was off does not open by itself. */
export const MIC_OWN_KEY = 'yoga2.mic.own.v1';
export const SOUND_KEY = 'yoga2.sound.wish.v1';
/** Shut as an AI from outside came in: the person is asked anew before each is opened (flow/default-media.js shutOut). On: to be asked. */
export const ASK_KEYS = { camera: 'yoga2.media.ask.v1', mic: 'yoga2.mic.ask.v1' };
/** unset: the wish while the person has not said yet (nothing saved). decided: they have said, on or off. */
export function mediaWishStore(getStorage = () => globalThis.localStorage, key = KEY, unset = true) {
  let wish = Boolean(unset), decided = false, storage = null;
  try { storage = getStorage(); const v = storage?.getItem(key); if (v === 'off') { wish = false; decided = true; } else if (v === 'on') { wish = true; decided = true; } } catch { /* in memory only */ }
  return {
    get value() { return wish; },
    get decided() { return decided; },
    set(on) { wish = Boolean(on); decided = true; try { storage?.setItem(key, wish ? 'on' : 'off'); } catch { /* in memory only */ } return wish; },
  };
}
