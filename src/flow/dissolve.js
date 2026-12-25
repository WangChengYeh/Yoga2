// Out of a show into its lesson (issue 2253): she and the camera go over by themselves (coach/show/arrive.js, player.js settleAt), but the show's
// things, its light and its fish were gone from one frame to the next. The show's last picture lies over the stage and fades: under it the lesson
// is there already. Nothing in it moves, so it is also for one who asked for less motion.
export const DISSOLVE_MS = 450;

export function createDissolve({ document, picture, scene, camera, frame = f => requestAnimationFrame(f), later = (f, ms) => setTimeout(f, ms) }) {
  let last = null;
  const drop = one => { if (!one) return; one.remove(); one.width = one.height = 0; /* its memory now, not when the browser likes */ if (last === one) last = null; };
  return {
    /** The show is still on the stage: its picture is drawn once more (what was drawn before is gone from the canvas) and kept over it. */
    hold() {
      drop(last); const from = picture.canvas, box = from?.getBoundingClientRect?.(); if (!box?.width || !box.height || !from.parentNode) return false;
      const sheet = document.createElement('canvas'), pen = sheet.getContext?.('2d'); if (!pen) return false;
      sheet.width = from.width; sheet.height = from.height; picture.draw(scene, camera); pen.drawImage(from, 0, 0);
      sheet.className = 'show-last'; sheet.setAttribute('aria-hidden', 'true');
      Object.assign(sheet.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, pointerEvents: 'none', transition: `opacity ${DISSOLVE_MS}ms ease-out` });
      from.parentNode.append(sheet); last = sheet; return true;
    },
    /** The lesson is under it: it fades from the second frame on; the first is the longest, and the fade would be over in it. */
    fade() { const one = last; if (!one) return; frame(() => frame(() => { one.style.opacity = '0'; })); later(() => drop(one), DISSOLVE_MS + 1500); one.addEventListener?.('transitionend', () => drop(one)); },
  };
}
