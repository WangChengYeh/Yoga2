// 觸控 (docs/MODULES.md): the fingers and keys of a live game (flow/live-game.js) — a drag across
// the page steers, the arrow keys nudge. Buttons keep their own presses. Returns its removal.
export function onLiveInput(document, { drag = () => {}, key = () => {} } = {}) {
  let last = null;
  const width = () => document.documentElement?.clientWidth || 390;
  const down = e => {
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target?.closest?.('button')) return;
    last = { id: e.pointerId, x: e.clientX };
  };
  const move = e => {
    if (!last || e.pointerId !== last.id) return;
    const dx = e.clientX - last.x; last.x = e.clientX;
    if (dx) drag(dx, width());
  };
  const up = e => { if (last && e.pointerId === last.id) last = null; };
  const keys = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select')) return; // typed in a box (a report's line), or the browser's own
    if (e.key === 'ArrowLeft' || e.key === 'a') key(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd') key(1);
    else if (e.key === 'ArrowUp' || e.key === 'w') key(0);
  };
  const opts = { passive: true };
  if (drag) {
    document.addEventListener('pointerdown', down, opts);
    document.addEventListener('pointermove', move, opts);
    document.addEventListener('pointerup', up, opts);
    document.addEventListener('pointercancel', up, opts);
  }
  document.addEventListener('keydown', keys);
  return () => {
    if (drag) {
      document.removeEventListener('pointerdown', down, opts);
      document.removeEventListener('pointermove', move, opts);
      document.removeEventListener('pointerup', up, opts);
      document.removeEventListener('pointercancel', up, opts);
    }
    document.removeEventListener('keydown', keys);
  };
}
