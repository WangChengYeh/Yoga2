// 聲音輸出 (docs/MODULES.md, issue 584): everything the person hears leaves through here, and nothing else
// in src/ touches Web Audio, an <audio> player or speechSynthesis.
//   music   the shows' soundtracks, and the tap an iPhone needs before any sound (music.js)
//   cheer   the cheer dances' music, made on the phone (cheer.js)
//   speech  the browser's (or the app's) voice: the one place that reads window.speechSynthesis
//   wish    「聲音：開／關」 (wish.js)
// setMuted(on) silences all three at once; pause() / resume() are for pause.js.
import { setupSoundUnlock } from './music.js?v=0.17.114';
import { createCheerMusic, CHEERS, cheerScore } from './cheer.js?v=0.17.114';
import { setupSoundWish } from './wish.js?v=0.17.114';

export { CHEERS, cheerScore };

export function createSoundOut({ window: w = globalThis.window, onRuntime = () => {}, makeMusic = setupSoundUnlock, makeCheer = createCheerMusic } = {}) {
  const synthesis = w?.speechSynthesis || null, Utterance = w?.SpeechSynthesisUtterance || null;
  const now = () => (w?.performance || globalThis.performance).now(); let more = 0;
  const music = makeMusic({ window: w, onRuntime, talking: () => Boolean(synthesis?.speaking) || now() < more });
  // One audio clock for the page: the cheer music plays on the shows' (where there is Web Audio at all).
  const cheer = makeCheer(music.audioContext ? { shared: () => music.audioContext(), wake: () => music.wake?.() } : {});
  let muted = false, cheerHeld = false;
  const speech = {
    /** What voice-session.js speaks with (it keeps one sentence at a time, the queue and the echo). */
    synthesis, Utterance,
    get supported() { return Boolean(synthesis && Utterance); },
    get speaking() { return Boolean(synthesis?.speaking); },
    /** More lines are coming (a story is told): the pause between two of them is no quiet moment for the music to come back in. */
    expect(ms = 1200) { more = now() + ms; },
    /** So many ms a sentence must wait, because the music has just been started again (music.js). */
    get settles() { return music.settles || 0; },
    /** Whatever she is saying stops now. */
    cancel() { try { synthesis?.cancel(); } catch { /* already quiet */ } },
  };
  return {
    music, cheer, speech,
    /** 「聲音：關」: the shows' music, the cheer music and her voice, together. */
    setMuted(on) { muted = Boolean(on); music.setMuted(muted); cheer.setMuted(muted); if (muted) speech.cancel(); },
    get muted() { return muted; },
    // For pause.js: the cheer music stands still (a show's music is stopped and started by the show itself).
    pause() { if (cheer.playing) { cheerHeld = true; cheer.suspend?.(); } },
    resume() { if (cheerHeld) { cheerHeld = false; cheer.resume?.(); } },
    /** The 聲音 button and the wish it keeps (wish.js); the outputs are this module's own. */
    wish({ document, button, onRuntime: log = onRuntime, store, ...rest } = {}) {
      return setupSoundWish({ document, button, onRuntime: log, ...(store ? { store } : {}), ...rest, outputs: { silence: on => this.setMuted(on), cheerState: () => cheer.state || 'none', cheerResume: () => cheer.resume(), cheerPrime: () => cheer.prime?.() } });
    },
    /** For the debug bundle. */
    get diagnostics() { return { muted, music: { context: music.context, blocked: music.blocked, ran: music.ran, tapped: music.tapped, last: music.last }, cheer: cheer.state || 'none', speech: speech.supported }; },
  };
}
