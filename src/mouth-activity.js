// Whether the person's mouth is moving, from the camera (the person, 2026-12-14: 「camera 看到嘴巴在動，才把聲音
// 分析，其它時候都忽略麥克風的聲音，聲音讀進來不處理」). Each camera frame gives the face's jaw opening (MediaPipe's
// jawOpen, 0 closed – 1 wide open); talking opens and closes it. The microphone is listened to only while it moves,
// and a little after (the recogniser's words come 1–2 s after the sound).
export const MOUTH = Object.freeze({
  windowMs: 1500,   // the jaw is judged over this long
  swing: .06,       // it moved: highest minus lowest opening in the window at least this
  holdMs: 2500,     // the microphone stays open this long after the mouth last moved
});

export function createMouthActivity({ now = () => performance.now(), config = MOUTH } = {}) {
  let samples = [], movedAt = -Infinity, lastFaceAt = -Infinity;
  return {
    /** One camera frame: jawOpen (0–1), or null when no face was seen. */
    add(jawOpen, at = now()) {
      samples = samples.filter(s => at - s.at <= config.windowMs);
      if (!Number.isFinite(jawOpen)) return;
      lastFaceAt = at; samples.push({ at, v: jawOpen });
      let lo = Infinity, hi = -Infinity; for (const s of samples) { lo = Math.min(lo, s.v); hi = Math.max(hi, s.v); }
      if (samples.length >= 2 && hi - lo >= config.swing) movedAt = at;
    },
    /** True while the mouth moves, and holdMs after. */
    talking(at = now()) { return at - movedAt <= config.holdMs; },
    get diagnostics() { const at = now(); return { talking: at - movedAt <= config.holdMs, lastMoveMs: Number.isFinite(movedAt) ? Math.round(at - movedAt) : null, faceSeenMs: Number.isFinite(lastFaceAt) ? Math.round(at - lastFaceAt) : null, samples: samples.length }; },
    reset() { samples = []; movedAt = -Infinity; },
  };
}

/** The jaw opening from a FaceLandmarker result, or null without a face. */
export function jawOpenOf(result) {
  const cats = result?.faceBlendshapes?.[0]?.categories;
  const jaw = cats?.find?.(c => c.categoryName === 'jawOpen');
  return Number.isFinite(jaw?.score) ? jaw.score : null;
}
