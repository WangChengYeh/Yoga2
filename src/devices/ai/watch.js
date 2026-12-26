// What the app's own AI (native code, native.js) is asked and gives back, for the self-tests (coach/talk/ai-check.js, issue 2433).
/** Notes what the app's own AI is asked and gives back, from now on; once, however often it is called. The notes, or null: no AI in this app. */
export function watchAi(win = globalThis.window) {
  const bridge = win?.__yoga2NativeLLM;
  if (!bridge) return null;
  if (!bridge.__watched) {
    const generate = bridge.generate.bind(bridge), asked = bridge.__watched = [];
    bridge.generate = async (request) => {
      const note = { kind: request?.kind ?? null, text: null }; asked.push(note);
      try { const answer = await generate(request); note.text = String(answer?.text ?? ''); return answer; }
      catch (error) { note.error = String(error?.code || error?.message || error); throw error; }
    };
  }
  return bridge.__watched;
}
