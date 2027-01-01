import { HER_LINE } from './her-line.js?v=0.21.27';
// What the pause stops (#1785: moved out of app.js so a test can run it with fake parts, not read its text).
// 「暫停只是教練暫停」(2026-12-19): the pause stops the coach (her lesson, her show and its music, her voice), nothing
// else; the picture, the kittens and the camera go on. Her voice is left out of 'hearing' (devices/mic/rules.js, rule 3):
// while the person talks everything stops, and she answers. The lines she tells by herself (a story, an announcer) are not
// an answer: they are a part of their own and wait too. HER_LINE (her-line.js) is all of it standing for an AI's line: neither of the two is stopped by it.
//
// Does the lesson go on when the pause ends? One answer, kept here (`going`), whoever asks for it while the pause lasts
// (a question answered, a line of the person's, the bar, a level's course):
//   - told to play: it goes on when the last one lets go, never behind the open menu, at a kitten or over her answer;
//   - told to pause, or left for the town or another course: it does not.
// course(action): every action of the lesson, after it was done (app.js).
// parts: { state, dispatch, levels(), voice(), soundOut, letGo() } — levels and voice are read when the pause comes (they
// load late). letGo(): the person asks for the lesson: whatever can end by itself for it (the menu, the look at a kitten) ends.
// Nobody asked just now: a conversation's lesson comes back, a level's or Yoga's next course begins by itself, the page's address said so.
const NOT_ASKED = ['voice-ended', 'voice-cancelled', 'voice-stuck', 'level-course', 'address'];
export function registerPauseParts(pause, { state, dispatch, levels, voice, soundOut, letGo = () => {} }) {
  let going = false, own = false;
  const act = type => { own = true; try { dispatch({ type, by: 'pause' }); } finally { own = false; } };
  pause.register('lesson', { pause() { going = Boolean(state.playing); if (going) act('pause'); }, resume() { const on = going; going = false; if (on) act('play'); } });
  pause.register('levels', { pause: () => levels()?.pause(), resume: () => levels()?.resume() }); // a show and its music, a dance show's end
  pause.register('lines', { pause: () => voice()?.holdLines?.(), resume: () => voice()?.goLines?.() }, { except: [HER_LINE] }); // before her voice: the line she is saying is kept
  pause.register('voice', { pause: () => voice()?.hush(), resume: () => voice()?.unhush() }, { except: ['hearing', HER_LINE] }); // she stops talking; nothing new is said
  pause.register('sound', { pause: () => soundOut.pause(), resume: () => soundOut.resume() }); // the cheer music
  return {
    /** The lesson stands only for a line of an AI's, and goes on by itself after it: to that AI it is on. */
    get goesOn() { return going && pause.reasons.every(r => r === HER_LINE); },
    course(action) {
      if (own || !pause.isPaused('lesson')) return;
      if (state.playing) {
        if (!NOT_ASKED.includes(action.by)) letGo();
        if (pause.isPaused('lesson')) { going = true; act('pause'); }
      } else if (action.type === 'pause' || (action.type === 'seek' && action.pause)) going = false;
    },
  };
}
