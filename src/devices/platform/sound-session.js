// 平台・和別的 App 一起出聲 (docs/MODULES.md; ChengYeh, 2026-12-26: 「我们应该要支援整个是混音的」, and a call goes before everything that wants the
// microphone). The apps own the phone's sound session (iPhone: ios/Yoga2/SoundSession.swift; Android: its own) and tell the page of a call in another
// app: window.__yoga2Call, and the event app-call when it changes. A web page cannot know: there it is false.
// The page's own sound: 'ambient' plays together with other apps' sounds. Left to itself ('auto') WebKit takes a page that has once played an <audio> for a player, for
// the rest of the visit, and stops every other app: the empty sound of the first tap (sound-out/music.js) ended the voice of the AI the person was talking to, with Yoga's
// own microphone off (ChengYeh, 2027-01-01: 「有一点像是混音的模式」). In an app that is so always: the microphone is the app's. In a browser 'ambient' keeps the page
// from listening, so it is left to WebKit while the page's own microphone is wanted (listens), and only then: an open microphone stops the other app's voice, whatever a page says.
const native = w => { const ios = w?.webkit?.messageHandlers?.yoga2Speech, android = w?.Yoga2SoundNative; return ios ? (cmd, now) => ios.postMessage({ cmd: now ? `${cmd}-now` : cmd }) : android?.ask ? cmd => android.ask(cmd) : null; };
/** → { call, on(listener) → stop, onReset(listener) → stop, listens(on), microphoneOff(), diagnostics } */
export function createSoundSession({ window: w = globalThis, onRuntime = () => {} } = {}) {
  let call = Boolean(w.__yoga2Call); const listeners = new Set(), resets = new Set(), ask = native(w);
  const kind = type => { try { const s = w.navigator?.audioSession; if (!s || s.type === type) return; s.type = type; onRuntime('app-sound', { phase: type }); } catch { /* an older WebKit */ } };
  kind('ambient');
  const heard = event => { const now = Boolean(event?.detail?.on); if (now === call) return; call = now; onRuntime('app-call', { phase: call ? 'on' : 'off' }); for (const f of listeners) f(call); };
  const reset = () => { onRuntime('app-sound', { phase: 'reset' }); for (const f of resets) f(); };
  w.addEventListener?.('app-call', heard); w.addEventListener?.('app-sound-reset', reset);
  try { ask?.('look'); } catch { /* an older app */ }
  return {
    /** Another app has a call: its microphone is not ours to take. */
    get call() { return call; },
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    /** The phone's sound service began anew (iPhone): what the page had open there is gone, though it may still say that it runs. */
    onReset(listener) { resets.add(listener); return () => resets.delete(listener); },
    /** A browser's page: its own microphone is wanted (said before it is opened), or is not any more: then it mixes again. */
    listens(on) { if (!ask) kind(on ? 'auto' : 'ambient'); },
    /** Nobody listens any more: the app gives the microphone back, not after some quiet seconds. now: the button says off, so not even after her sentence (iPhone;
     *  Android has let go of it at once anyway). */
    microphoneOff(now = false) { try { ask?.('off', now); } catch { /* an older app */ } },
    get diagnostics() { return { app: Boolean(ask), call, mixes: w.navigator?.audioSession?.type ?? null }; },
    dispose() { w.removeEventListener?.('app-call', heard); w.removeEventListener?.('app-sound-reset', reset); listeners.clear(); resets.clear(); },
  };
}
/** Said while the person wants to be heard and a call has the microphone: why she does not listen, and that it comes back by itself. */
export const CALL_SAYS = '別的 App 正在通話或播放聲音，我先不聽，把麥克風讓給它。結束後會自己恢復。';
/** The same, on the menu's line. */
export const CALL_WAITS = '別的 App 正在通話或播放聲音，先不聽；結束後會自己恢復。';
export const CALL_NO = '別的 App 正在通話，麥克風歸它，現在開不了。通話結束再試。';
/** Once in each call, as soon as the person wants to be heard: at its start, or at 「開始帶練」 with music or a call that was on before. It is taken back when the
 *  call is over: a call answered with the page hidden ended there, and coming back she said that it was still on.
 *  wants(): the microphone is wished for and the person is here; say(text) → { drop() } or null. */
export function createCallTold({ call, wants, say }) {
  let told = null;
  return { look(again = false /* asked for by a press */) { if (!call()) { told?.drop?.(); told = null; return; } if (!wants() || (told && !again)) return; told?.drop?.(); told = say(CALL_SAYS) || {}; } };
}
