// Whether the person's mouth is moving, from the camera (the person, 2026-12-14: 「camera 看到嘴巴在動，才把聲音
// 分析，其它時候都忽略麥克風的聲音，聲音讀進來不處理」). Each camera frame gives the face's jaw opening (MediaPipe's
// jawOpen, 0 closed – 1 wide open); talking opens and closes it. The microphone is listened to only while it moves,
// and a little after (the recogniser's words come 1–2 s after the sound).
export const MOUTH = Object.freeze({
  windowMs: 1500,   // the jaw is judged over this long
  swing: .03,       // it moved: highest minus lowest opening in the window at least this (was .06: issue 607,
                    // 「要嘴巴張很大才看的到？」; a phone gives 2–3 face frames a second, so talking is caught at few points)
  holdMs: 2500,     // the microphone stays open this long after the mouth last moved
  slowMs: 5000,     // read less often (a level's show: one frame every 2 s, SHOW_GAP), the window grows to three readings, at most this
});

export function createMouthActivity({ now = () => performance.now(), config = MOUTH } = {}) {
  let samples = [], movedAt = -Infinity, lastFaceAt = -Infinity, readAt = -Infinity, readBefore = -Infinity;
  // What was measured, for the debug bundle (issue 607 had only talking: false): the swing now, the largest of the
  // last 30 s, and the last openings.
  let swingNow = 0; const swings = [];
  return {
    /** One camera frame: jawOpen (0–1), or null when no face was seen. */
    add(jawOpen, at = now()) {
      // The window holds readings enough to see the jaw swing, however seldom the camera is read: with 1.5 s and a reading every
      // 2 s there was never a second one to compare, and nothing said in a show was heard.
      const gap = at - readAt; readBefore = readAt; readAt = at;
      const within = Math.min(config.slowMs ?? config.windowMs, Math.max(config.windowMs, Number.isFinite(gap) ? gap * 2.4 : 0));
      samples = samples.filter(s => at - s.at <= within);
      if (!Number.isFinite(jawOpen)) return;
      lastFaceAt = at; samples.push({ at, v: jawOpen });
      let lo = Infinity, hi = -Infinity; for (const s of samples) { lo = Math.min(lo, s.v); hi = Math.max(hi, s.v); }
      swingNow = samples.length >= 2 ? hi - lo : 0;
      swings.push({ at, v: swingNow }); while (swings.length && at - swings[0].at > 30000) swings.shift();
      if (samples.length >= 2 && hi - lo >= config.swing) movedAt = at;
    },
    /** True while the mouth moves, and holdMs after. */
    talking(at = now()) { return at - movedAt <= config.holdMs; },
    /** No telling now: the last reading is older than the window, or there was none near enough before it to compare it with. */
    unseen(at = now()) { return at - readAt > config.windowMs || readAt - readBefore > config.slowMs; },
    get diagnostics() { const at = now(); return { swing: +swingNow.toFixed(3), swingMax30s: +Math.max(0, ...swings.map(x => x.v)).toFixed(3), needs: config.swing, jaw: samples.slice(-6).map(x => +x.v.toFixed(3)), talking: at - movedAt <= config.holdMs, lastMoveMs: Number.isFinite(movedAt) ? Math.round(at - movedAt) : null, faceSeenMs: Number.isFinite(lastFaceAt) ? Math.round(at - lastFaceAt) : null, samples: samples.length }; },
    reset() { samples = []; movedAt = -Infinity; readAt = readBefore = -Infinity; swingNow = 0; },
  };
}

/** The jaw opening from a FaceLandmarker result, or null without a face. */
export function jawOpenOf(result) {
  const cats = result?.faceBlendshapes?.[0]?.categories;
  const jaw = cats?.find?.(c => c.categoryName === 'jawOpen');
  return Number.isFinite(jaw?.score) ? jaw.score : null;
}
