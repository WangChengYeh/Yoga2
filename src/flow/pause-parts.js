// What the pause stops (#1785: moved out of app.js so a test can run it with fake parts, not read its text).
// 「暫停只是教練暫停」(2026-12-19): the pause stops the coach (her lesson, her show and its music, her voice), nothing
// else; the picture, the kittens and the camera go on. Her voice is left out of 'hearing' (devices/mic/rules.js, rule 3):
// while the person talks everything stops, and she answers.
// parts: { state, dispatch, levels(), voice(), soundOut } — levels and voice are read when the pause comes (they load late).
export function registerPauseParts(pause, { state, dispatch, levels, voice, soundOut }) {
  let lesson = false;
  pause.register('lesson', { pause() { lesson = Boolean(state.playing); if (lesson) dispatch({ type: 'pause', by: 'pause' }); }, resume() { if (lesson) dispatch({ type: 'play' }); lesson = false; } });
  pause.register('levels', { pause: () => levels()?.pause(), resume: () => levels()?.resume() }); // a show and its music, a dance show's end
  pause.register('voice', { pause: () => voice()?.hush(), resume: () => voice()?.unhush() }, { except: ['hearing'] }); // she stops talking; nothing new is said
  pause.register('sound', { pause: () => soundOut.pause(), resume: () => soundOut.resume() }); // the cheer music
}
