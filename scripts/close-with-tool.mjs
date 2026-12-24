// A test tool's own browser closes with the tool, however it ends (issue 2166): `finally` is not run when the tool is stopped
// (SIGTERM, Ctrl-C) or calls process.exit, and a headless Chrome left behind goes on drawing the 3D for hours.
const children = new Set();
export function closeWithTool(child) {
  if (!child) return child;
  if (!children.size) {
    process.on('exit', () => { for (const c of children) c.kill(); });
    for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) if (!process.listenerCount(signal)) process.once(signal, () => process.exit(code));
  }
  children.add(child); // one that has closed already: kill() does nothing
  return child;
}
