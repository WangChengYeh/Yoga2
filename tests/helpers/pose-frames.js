// The moments of every lesson that the pose checks look at: the middle of
// each hold, or the middle of a lesson without holds.
export function poseFrames(lessons) {
  return Object.entries(lessons).flatMap(([id, lesson]) =>
    (lesson.holds?.length ? lesson.holds.map(([start, end]) => (start + end) / 2) : [lesson.duration / 2])
      .map((time) => ({ id, name: lesson.name, time })));
}
