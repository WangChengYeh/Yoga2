// Decide the default body-atlas route independently of the Mac photo preparation.
// Unsupported is the only permitted automatic fall through; runtime errors must be visible.
export function narrowBakeArgs({ coach, glb, force = false, script, folder, base }) {
  if (coach !== 'luna' || !glb) return null;
  return [script, folder, base, glb, ...(force ? [] : ['--auto'])];
}

export function narrowBakeResult(result, force, made) {
  if (result.status === 3 && !force) return 'unsupported';
  return result.status === 0 && made ? 'baked' : 'failed';
}
