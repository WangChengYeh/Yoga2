// AI 只在瑜伽時 (issue 1189:「只有瑜伽的時候才需要Gemma，其它時候都剩記憶體」). The AI (Gemma, 2.6 GB on an
// iPhone's graphics card) is wanted while the person does yoga: in the hall, or a town level teaching its lesson
// through the course engine. Anywhere else (the town, a level's show) it is let go, so the 3D has the memory; back
// to yoga, it loads again. This is the one place that decides it: the voice panel asks `wanted` before any load.
export function createYogaAI({ onChange = () => {} } = {}) {
  let hall = true, lesson = false;
  const wanted = () => hall || lesson;
  const set = (nextHall, nextLesson) => {
    const was = wanted(); hall = nextHall; lesson = nextLesson;
    if (wanted() !== was) onChange(wanted());
  };
  return {
    get wanted() { return wanted(); },
    /** The town (play mode) came on or went off. */
    town(on) { set(!on, lesson); },
    /** A level started (true) or left (false) its lesson. */
    lesson(on) { set(hall, Boolean(on)); },
  };
}
