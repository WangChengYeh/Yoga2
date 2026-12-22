// Page side of the apps' speech recognition: a webkitSpeechRecognition that forwards to the app
// (Yoga2SpeechNative.post, one JSON string per command) and receives its events (__yoga2Speech.receive).
// The one copy for all four apps (issue 658): Android and Windows give Yoga2SpeechNative themselves; the Mac
// and iPhone apps load this file and put a Yoga2SpeechNative in front of their WebKit message handler.
(() => {
  const native = window.Yoga2SpeechNative;
  if (!native) return;
  // From anywhere, not from 1: a page that comes after one that went (its process ended, a reload) must not take the old page's answers for its own.
  let next = 1 + Math.floor(Math.random() * 1e9); const live = new Map();
  class AppSpeechRecognition {
    constructor() { this.lang = 'zh-TW'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
      for (const name of ['onstart','onend','onerror','onresult','onaudiostart','onaudioend','onsoundstart','onsoundend','onspeechstart','onspeechend','onnomatch']) this[name] = null;
      this._id = 0; this._results = []; }
    start() { if (this._id) throw new DOMException('already started', 'InvalidStateError');
      this._id = next++; this._results = []; live.set(this._id, this); native.post(JSON.stringify({ cmd: 'start', id: this._id, lang: this.lang })); }
    stop() { if (this._id) native.post(JSON.stringify({ cmd: 'stop', id: this._id })); }
    abort() { if (this._id) native.post(JSON.stringify({ cmd: 'abort', id: this._id })); }
    _receive(message) {
      const call = (name, event) => { try { this['on' + name] && this['on' + name](event); } catch (error) { setTimeout(() => { throw error; }); } };
      if (message.type === 'result') {
        const alternative = { transcript: message.transcript, confidence: message.confidence };
        const result = Object.assign([alternative], { isFinal: message.isFinal, item: i => [alternative][i] });
        const index = this._results.length && !this._results[this._results.length - 1].isFinal ? this._results.length - 1 : this._results.length;
        this._results[index] = result;
        if (message.isFinal || this.interimResults) call('result', { resultIndex: index, results: Object.assign(this._results.slice(), { item: i => this._results[i] }) });
        return;
      }
      if (message.type === 'error') return call('error', { error: message.error, message: message.error });
      if (message.type === 'end') { live.delete(this._id); this._id = 0; }
      call(message.type, { type: message.type });
    }
  }
  window.__yoga2Speech = { receive(message) { const recognition = live.get(message.id); if (recognition) recognition._receive(message); } };
  window.SpeechRecognition = AppSpeechRecognition;
  window.webkitSpeechRecognition = AppSpeechRecognition;
})();
