// 聲音輸出 (docs/MODULES.md, issue 584): everything the person hears leaves through here, and nothing else
// in src/ touches Web Audio, an <audio> player or speechSynthesis.
//   music   the shows' soundtracks, and the tap an iPhone needs before any sound (music.js)
//   cheer   her dances' music, made on the phone (cheer.js), on the dances' own plan (dance-time.js)
//   speech  the browser's (or the app's) voice: the one place that reads window.speechSynthesis
//   floor   who has the phone's sound now, her voice or the music: one place decides (floor.js)
//   wish    「聲音：開／關」 (wish.js)
// setMuted(on) silences all three at once; pause() / resume() are for pause.js.
import { setupSoundUnlock } from './music.js?v=0.21.29';
import { createFloor } from './floor.js?v=0.21.29';
import { createCheerMusic, CHEERS, cheerScore } from './cheer.js?v=0.21.29';
import { setupSoundWish } from './wish.js?v=0.21.29';

export { CHEERS, cheerScore };

export function createSoundOut({ window: w = globalThis.window, onRuntime = () => {}, makeMusic = setupSoundUnlock, makeCheer = createCheerMusic } = {}) {
  const synthesis = w?.speechSynthesis || null, Utterance = w?.SpeechSynthesisUtterance || null;
  const floor = createFloor({ talking: () => synthesis?.speaking, onRuntime });
  const music = makeMusic({ window: w, onRuntime, floor });
  // One audio clock for the page: the cheer music plays on the shows' (where there is Web Audio at all).
  const cheer = makeCheer(music.audioContext ? { shared: () => music.audioContext(), wake: () => music.wake?.() } : {}); floor.wants(() => Boolean(cheer.wants)); music.onClock?.(() => cheer.sync?.());
  let muted = false, cheerHeld = false, speaker = null, pressed = () => {}, shown = () => {};
  // Her voice and the music apart, for the AI the person has let in (flow/remote.js): null, as the person's button says; else as the AI has it.
  const outside = { coach: null, music: null }, heard = part => outside[part] ?? !muted;
  const apply = () => { const quiet = !heard('music'); music.setMuted(quiet); cheer.setMuted(quiet); if (!heard('coach')) speech.cancel(); };
  const speech = {
    /** What voice-session.js speaks with (it keeps one sentence at a time, the queue and the echo). */
    synthesis, Utterance,
    get supported() { return Boolean(synthesis && Utterance); },
    get speaking() { return Boolean(synthesis?.speaking); },
    /** More lines are coming (a story is told): the pause between two of them is no quiet moment for the music to come back in. */
    expect(ms) { floor.expect(ms); },
    /** So many ms a sentence must wait, because the music has just been started again (floor.js). */
    get settles() { return floor.settles; },
    /** Who speaks with it (speaker.js) says how a sentence is stopped, so it knows that it is over (issue 835). */
    spokenBy(stop) { speaker = stop; },
    /** Whatever she is saying stops now. */
    cancel() { if (speaker) return void speaker(); try { synthesis?.cancel(); } catch { /* already quiet */ } },
  };
  return {
    music, cheer, speech, floor,
    /** 「聲音：關」: the shows' music, the cheer music and her voice, together. */
    setMuted(on) { muted = Boolean(on); apply(); },
    get muted() { return muted; },
    /** Somebody hears nothing (issue 2532): the music is started anew, no switch is touched. → what became of it (floor.js restart). */
    restart: () => floor.restart(),
    /** The phone took its sound away, whatever the clock says: '3d' (the 3D's memory went, and the page's sound lives beside it) or 'reset' (its sound service began anew). */
    lost: why => music.doubt?.(why),
    /** What is heard now: 'coach' (her voice) or 'music' (the shows', the cheers', their effects). */
    heard,
    /** Only one of the two is heard: the one that is not, else null. The button shows it, and a press of it gives both back as the person had them (issue 2657). */
    get lacks() { return heard('coach') === heard('music') ? null : heard('coach') ? 'music' : 'coach'; },
    /** The AI's own switch for one of the two; what the person's button says already needs none. */
    turn(part, on) { outside[part] = Boolean(on) === !muted ? null : Boolean(on); apply(); shown(); },
    /** The person pressed the button: it counts for both. */
    asPerson() { outside.coach = outside.music = null; pressed(); },
    /** Told at each such press: what the AI had set there is over (flow/remote.js). */
    onPerson(tell) { pressed = tell; },
    // For pause.js: the cheer music stands still (a show's music is stopped and started by the show itself).
    pause() { if (cheer.playing) { cheerHeld = true; cheer.suspend?.(); } },
    resume() { if (cheerHeld) { cheerHeld = false; cheer.resume?.(); } },
    /** The 聲音 button and the wish it keeps (wish.js); the outputs are this module's own. */
    wish({ document, button, onRuntime: log = onRuntime, store, ...rest } = {}) {
      const wish = setupSoundWish({ document, button, onRuntime: log, ...(store ? { store } : {}), ...rest, onPress: () => this.asPerson(), isOn: () => heard('coach') || heard('music'), lacks: () => this.lacks, outputs: { silence: on => this.setMuted(on), cheerState: () => cheer.state || 'none', cheerResume: () => cheer.resume(), cheerPrime: () => cheer.prime?.(), look: front => music.look?.(front) } });
      shown = () => wish.check(); return wish;
    },
    /** For the debug bundle. */
    get diagnostics() { return { muted, coachHeard: heard('coach'), musicHeard: heard('music'), music: { context: music.context, deaf: music.deaf ?? null, blocked: music.blocked, ran: music.ran, tapped: music.tapped, last: music.last }, cheer: cheer.state || 'none', floor: floor.diagnostics, speech: speech.supported }; },
  };
}
