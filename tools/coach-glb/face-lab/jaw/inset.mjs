// Apply after setSpeech or the singing controls, once per frame. Never accumulate offsets.
export function drawInCorners(coach) {
  coach.traverse(mesh => {
    const d = mesh.morphTargetDictionary, weights = mesh.morphTargetInfluences;
    if (!weights || !Number.isInteger(d?.mouthNarrow)) return;
    const open = weights[d.mouthOpen], smile = 1 - weights[d.mouthClosed];
    const rounded = Math.min(1, (weights[d.viseme_oh] || 0) + (weights[d.viseme_ou] || 0));
    // Rounded vowels supply their own contraction. Ee can still widen relative to aa.
    weights[d.mouthNarrow] = (1 - rounded) * Math.min(.96, Math.max(1.82 * open, .95 * smile));
  });
}
