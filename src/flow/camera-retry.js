// The camera's pose model would not load (issue 627: every 3 s, for good): if the server answers, the page remembers the
// failure and starts again once nothing is going on (not in a lesson, a show or a level). Moved out of app.js (#1785).
// codeFiles: { serverAnswers(), mayRestart, restart({reason}) }; busy(): a lesson, show or level is on; wait(ms): a promise.
export function createCameraRetry({ codeFiles, record, busy, wait = (ms) => new Promise((r) => setTimeout(r, ms)), every = 5000 }) {
  let running = null;
  return function cameraCodeFailed() {
    if (running) return running;
    running = (async () => {
      if (!(await codeFiles.serverAnswers())) { record('code-load', { phase: 'server-down', code: 'camera' }); return; }
      record('code-load', { phase: 'remembered', code: 'camera' });
      while (busy()) await wait(every);
      if (codeFiles.mayRestart) codeFiles.restart({ reason: 'camera' });
    })().finally(() => { running = null; });
    return running;
  };
}
