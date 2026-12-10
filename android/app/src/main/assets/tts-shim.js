// Page side of Android speech output: a speechSynthesis that forwards to the app (Yoga2TtsNative,
// Android TextToSpeech) and receives its start / end / error events. Android's WebView has none.
(() => {
  const native = window.Yoga2TtsNative;
  if (!native) return;
  let next = 1, voices = [];
  const live = new Map();
  const load = () => { try { voices = JSON.parse(native.voices() || '[]').map(v => ({ name: v.name, voiceURI: v.name, lang: v.lang, localService: Boolean(v.local), default: false })); } catch { voices = []; } };
  class AppSpeechSynthesisUtterance {
    constructor(text = '') { this.text = String(text); this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.onstart = this.onend = this.onerror = this.onpause = this.onresume = this.onboundary = this.onmark = null; }
  }
  const synthesis = {
    paused: false, onvoiceschanged: null,
    get speaking() { return live.size > 0; },
    get pending() { return live.size > 1; },
    getVoices() { if (!voices.length) load(); return voices.slice(); },
    speak(utterance) { const id = 'u' + next++; live.set(id, utterance); native.speak(id, String(utterance.text), utterance.lang || 'zh-TW', Number(utterance.rate) || 1, Number(utterance.pitch) || 1, utterance.volume == null ? 1 : Number(utterance.volume), utterance.voice?.name || ''); },
    cancel() { live.clear(); native.cancel(); },
    pause() {}, resume() {},
    addEventListener(type, fn) { if (type === 'voiceschanged') this.onvoiceschanged = fn; }, removeEventListener() {},
  };
  window.__yoga2Tts = { receive(message) {
    if (message.type === 'voices') { load(); try { synthesis.onvoiceschanged?.({ type: 'voiceschanged' }); } catch (error) { setTimeout(() => { throw error; }); } return; }
    const utterance = live.get(message.id); if (!utterance) return;
    if (message.type !== 'start') live.delete(message.id);
    const handler = utterance['on' + message.type];
    try { handler && handler.call(utterance, { type: message.type, error: message.error, utterance }); } catch (error) { setTimeout(() => { throw error; }); }
  } };
  Object.defineProperty(window, 'speechSynthesis', { value: synthesis, configurable: true });
  window.SpeechSynthesisUtterance = AppSpeechSynthesisUtterance;
})();
