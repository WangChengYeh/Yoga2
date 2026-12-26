// Three things, kept apart for every device (the person, 2026-12-15: 「麥克風、聲音輸出、相機輸入、人要求的、對應要系統
// 權限，跟內部要不要聲音輸出、要不要影像輸入，是兩件事」; issue 219 before it: 「把人要不要開啟、app 有沒有開啟, 兩者分開」):
//   wish    what the person asked for with the button. Saved. Only the person changes it.
//   system  what the system has given: the permission, and whether the device is open now.
//   need    whether the program has a use for it at this moment (default: yes).
// A device is open when all three say so. The button shows the wish, and a mark when the system has not given
// the permission; the program not needing it for a while changes nothing the person sees.
// - Until the person has said (nothing saved yet) the camera and the microphone are not asked for: the first 「開始帶練」, or
//   their own buttons, is the wish (the quality check, 2026-12-21: 「第一次打開連跳權限」: the app asked for the camera, the
//   microphone and speech recognition the moment it opened, before the person had seen what for). Said once, it is saved,
//   and the next start opens what was wished without a tap, as before.
// - Refused permission does NOT turn the wish off: the button stays on with its mark, and the app asks again
//   when the person comes back to it (「app 切換回來，就要看權限回來沒，沒有就去要」) or turns the button on again.
//   「不允許」 is an answer: no other tap asks (issue 905: 「點相機不允許，還是無法禁止」).
// - The camera's wish, and the microphone's under it (issue 1428: 「Camera 開，麥克風開或關，camera 關，麥克風就關」;
//   issue 219 had them one: by the sound rules the microphone is read only while the camera sees the mouth).
//   The microphone is wanted when both are on; the camera off closes it, the camera on again brings back what the
//   microphone's button last said.
// Pure: what to do now. `denied`: refused just now, do not ask again until asked to (`retry`).
export function mediaActions({ wish, micWish = true, visible = true, holdMic = false, need = {}, retry = false, camera = {}, mic = {} }) {
  const out = [], needCamera = need.camera !== false, needMic = need.mic !== false && !holdMic;
  if (!wish) {
    if (camera.open || camera.busy) out.push('camera-stop');
    if (mic.open || mic.busy) out.push('mic-stop');
    return out;
  }
  if (!visible) return out; // the system's: back in front, the next check opens them
  if (!needCamera) { if (camera.open) out.push('camera-stop'); }
  else if (!camera.open && !camera.busy && !camera.unsupported && (!camera.denied || retry)) out.push('camera-start');
  if (!micWish || need.mic === false) { if (mic.open || (!micWish && mic.busy)) out.push('mic-stop'); }
  else if (needMic && !mic.open && !mic.busy && !mic.unsupported && (!mic.denied || retry)) out.push('mic-start');
  return out;
}
/** What a device's button shows: 'off' (the person's wish), 'blocked' (wanted, the system has not given it), 'on'. */
export function deviceLook({ wish, open = false, denied = false, unsupported = false }) {
  if (!wish) return 'off';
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
export const MIC_KEY = 'yoga2.mic.wish.v1'; // issue 1428: the microphone's own, under the camera's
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
    /** As before anything was said. */
    forget() { wish = Boolean(unset); decided = false; try { storage?.removeItem(key); } catch { /* in memory only */ } },
  };
}
