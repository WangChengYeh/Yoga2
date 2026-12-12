// Camera and microphone: the person's wish and what the app has open are two things (issue 219,
// the person: 「相機麥克風是一體的，把人要不要開啟、app 有沒有開啟, 兩者分開」).
// - One wish for both, saved. The person turns them off: the app closes both. On: the app tries
//   to open both, and checks often (the system closes them when the app goes to the background:
//   back in front with the wish on, they open again).
// - Asked for permission and refused while the wish was on: the wish becomes off.
// - The microphone open and the sound used are two things: a show may stop listening (hold) while
//   the wish stays on; it is not reopened until the show lets go.
// Pure: what to do now, from the wish and what is open.
export function mediaActions({ wish, visible = true, holdMic = false, camera = {}, mic = {} }) {
  const out = [];
  const denied = camera.denied || mic.denied;
  if (wish && denied) return ['wish-off', ...(camera.open || camera.busy ? ['camera-stop'] : []), ...(mic.open || mic.busy ? ['mic-stop'] : [])];
  if (!wish) {
    if (camera.open || camera.busy) out.push('camera-stop');
    if (mic.open || mic.busy) out.push('mic-stop');
    return out;
  }
  if (!visible) return out; // the system's: back in front, the next check opens them
  if (!camera.open && !camera.busy && !camera.unsupported) out.push('camera-start');
  if (!holdMic && !mic.open && !mic.busy && !mic.unsupported) out.push('mic-start');
  return out;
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
export const SOUND_KEY = 'yoga2.sound.wish.v1';
export function mediaWishStore(getStorage = () => globalThis.localStorage, key = KEY) {
  let wish = true, storage = null;
  try { storage = getStorage(); const v = storage?.getItem(key); if (v === 'off') wish = false; } catch { /* in memory only */ }
  return {
    get value() { return wish; },
    set(on) { wish = Boolean(on); try { storage?.setItem(key, wish ? 'on' : 'off'); } catch { /* in memory only */ } return wish; },
  };
}
