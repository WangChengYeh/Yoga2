// Room for the on-screen keyboard (issue 566). The apps no longer shrink the page when the keyboard
// comes up (the whole practice room was squeezed into the top half), so the page itself keeps what
// is being typed in visible: --keyboard is the height the keyboard covers, and the focused field is
// scrolled into what is left.
export function keyboardCover(layoutHeight, viewport) {
  if (!viewport || !(layoutHeight > 0)) return 0;
  const zoom = viewport.scale || 1, covered = zoom > 1.01 ? layoutHeight - viewport.height * zoom : layoutHeight - viewport.height - (viewport.offsetTop || 0); // the page made larger with two fingers shows less of itself: no keyboard
  return covered > 80 ? Math.round(covered) : 0; // under 80 px is a toolbar, not a keyboard
}
const TYPING = new Set(['INPUT', 'TEXTAREA']);
export function setupKeyboardRoom({ window: win = globalThis.window, document: doc = globalThis.document, onChange = () => {} } = {}) {
  const viewport = win?.visualViewport; if (!viewport || !doc) return { dispose() {} };
  let last = -1;
  const show = () => { const el = doc.activeElement; if (el && TYPING.has(el.tagName)) el.scrollIntoView?.({ block: 'center', behavior: 'instant' }); };
  const update = () => {
    const cover = keyboardCover(win.innerHeight, viewport);
    if (cover !== last) { last = cover; doc.documentElement.style.setProperty('--keyboard', `${cover}px`); doc.documentElement.toggleAttribute?.('data-keyboard', cover > 0); onChange(cover); }
    // The page itself must not be pushed up behind the keyboard: only the menu scrolls.
    if (cover && (win.scrollY || doc.documentElement.scrollTop)) win.scrollTo(0, 0);
    if (cover) win.requestAnimationFrame?.(show);
  };
  const focus = () => win.setTimeout(update, 350); // the keyboard takes about a third of a second to come up
  viewport.addEventListener('resize', update); viewport.addEventListener('scroll', update); doc.addEventListener('focusin', focus);
  update();
  return { dispose() { viewport.removeEventListener('resize', update); viewport.removeEventListener('scroll', update); doc.removeEventListener('focusin', focus); } };
}
