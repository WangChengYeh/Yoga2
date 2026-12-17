// For a test of something that takes time: the clock is the test's own, so a slow machine cannot break it and nobody waits.
//   test('…', async t => { const wait = ownTime(t); … await wait(450); … })
export function ownTime(t) {
  const real = performance.now; t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] }); performance.now = () => Date.now(); t.after(() => { performance.now = real; });
  const settle = () => new Promise(r => setImmediate(r));
  return async ms => { await settle(); for (let left = ms; left > 0; left -= 10) { t.mock.timers.tick(Math.min(10, left)); await settle(); } if (!ms) { t.mock.timers.tick(0); await settle(); } };
}
