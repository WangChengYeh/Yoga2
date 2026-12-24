// AI 只在瑜伽時 (issue 1189:「只有瑜伽的時候才需要Gemma，其它時候都剩記憶體」). The AI (Gemma, 2.6 GB on an
// iPhone's graphics card) is wanted while the person does yoga: in the hall, or a town level teaching its lesson
// through the course engine. Anywhere else (the town, a level's show) it is let go, so the 3D has the memory; back
// to yoga, it loads again. This is the one place that decides it: the voice panel asks `wanted` before any load.
//
// Loading it holds the graphics card, and the picture stood still for 0.6 s just as a show glided into its lesson (issue 2199, the
// OnePlus). So when a level's lesson begins it waits for still(): she stands in a hold, or the lesson is paused, where a stop is not
// seen; at most MOST_WAIT (the latest first hold of a lesson is at 22 s). In the hall it loads at once.
export const MOST_WAIT = 25000, LOOK = 250;
/** What still() asks of a hold: this many seconds of it left (the load begins about a second before the picture stops). */
export const HOLD_LEFT = 3;
export function createYogaAI({ onChange = () => {}, still = () => true, later = (fn, ms) => setTimeout(fn, ms), clear = id => clearTimeout(id) } = {}) {
  let hall = true, lesson = false, waiting = null;
  const stop = () => { if (waiting != null) clear(waiting); waiting = null; };
  const look = waited => { waiting = null; if (still() || waited >= MOST_WAIT) onChange(true); else waiting = later(() => look(waited + LOOK), LOOK); };
  const wanted = () => hall || lesson;
  const set = (nextHall, nextLesson) => {
    const was = wanted(); hall = nextHall; lesson = nextLesson;
    if (hall && waiting != null) { stop(); onChange(true); return; } // back in the hall while it still waited
    if (wanted() === was) return;
    stop(); if (wanted() && !hall) look(0); else onChange(wanted());
  };
  return {
    get wanted() { return wanted(); },
    /** The town (play mode) came on or went off. */
    town(on) { set(!on, lesson); },
    /** A level started (true) or left (false) its lesson. */
    lesson(on) { set(hall, Boolean(on)); },
  };
}
