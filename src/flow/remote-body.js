// 流程層・AI 動教練的骨架，滿意了存成課 (docs/REMOTE.md, issue 2477). The lesson stands still at one pose; the AI moves her joints there (coach/lesson/adjust.js), is told
// what she is like now, and when the expert says it is right the pose goes into a course pack: another course beside the old one, or in its place.
import { COURSE, LESSONS, courseFrame, courseOf, coachMotionAt, mirrorMotion } from '../coach/lesson/course.js?v=0.20.100';
import { mirrorAdjust } from '../coach/lesson/adjust.js?v=0.20.100';
import { mirrorPlace, sayPlace, wrongPlace } from '../coach/lesson/pose-places.js?v=0.20.100';
import { movePose, writePose } from '../courses/pack-write.js?v=0.20.100';
import { packText } from './remote-packs.js?v=0.20.100';

/** figure: { draft, read(), turned() → true when her left is on the picture's left (seen from behind) }; packs: remote-packs.js; state, dispatch: the lesson's. */
export function createRemoteBody({ figure, packs, state, dispatch }) {
  const draft = figure?.draft, now = () => { const f = courseFrame(state.time); return { lesson: f.lesson, index: f.index, time: f.localTime }; };
  const startOf = index => LESSONS.slice(0, index).reduce((sum, l) => sum + l.duration, 0);
  return {
    read() { const s = figure?.read(); if (!s) return null; const { lesson, time } = now(); return { ...s, moved: draft.here(lesson.id, time) ? draft.list : [] }; },
    hold(number, seconds) {
      const index = number === undefined ? now().index : number - 1, l = LESSONS[index]; if (!l) return null;
      const held = l.holds.find(([a, b]) => (a + b) / 2 >= (number === undefined ? now().time : 0)) ?? l.holds.at(-1), at = seconds ?? (held ? (held[0] + held[1]) / 2 : l.duration / 2); if (!(at >= 0 && at <= l.duration)) return null;
      dispatch({ type: 'pause', by: 'remote' }); dispatch({ type: 'seek', time: startOf(index) + Math.min(at, l.duration - .02), pause: true, by: 'remote' });
      return { number: index + 1, name: l.name, seconds: +at.toFixed(1), of: l.duration };
    },
    move(step) {
      if (state.playing) return { ok: false, error: '教練正在動。先用 hold_pose 停在一個姿勢。' };
      const { lesson, time } = now(); if (!draft.add(lesson.id, time, step)) return { ok: false, error: '這個姿勢已經改了 40 步，先存起來再繼續。' };
      return { ok: true, steps: draft.list.length, now: this.read() };
    },
    /** An arm, a leg, the waist or the head to a usual place at once (issue 2544). sides 'screen': left and right as the picture shows them. */
    place({ part, to, sides }) {
      const wrong = wrongPlace({ part, to }); if (wrong) return { ok: false, why: 'arguments', error: wrong };
      if (state.playing) return { ok: false, error: '教練正在動。先用 hold_pose 停在一個姿勢。' };
      const { lesson, time } = now(); if (coachMotionAt(lesson.id, time).floor?.on > 0) return { ok: false, error: '這是地板上的姿勢，手腳撐著她，不能這樣擺。用 move_joint 一點一點動。' };
      const hers = sides === 'screen' && !figure.turned?.() ? mirrorPlace({ part, to }) : { part, to };
      if (!draft.add(lesson.id, time, hers)) return { ok: false, error: '這個姿勢已經改了 40 步，先存起來再繼續。' };
      return { ok: true, said: sayPlace(hers), steps: draft.list.length, now: this.read() };
    },
    undo: n => draft.undo(n),
    save({ mode, name, pack: id }) {
      const { lesson, time } = now(); if (!draft.list.length || !draft.here(lesson.id, time)) return { ok: false, error: '現在這個姿勢沒有改過。先 hold_pose，再 set_pose 或 move_joint。' };
      const own = COURSE.pack ?? courseOf(COURSE), text = packText(own); if (!text) return { ok: false, error: '這堂課是小鎮一關自己的，不能改。回瑜伽館上這堂課再改。' };
      const pack = JSON.parse(text), lessonId = lesson.id.startsWith(`${pack.id}-`) ? lesson.id.slice(pack.id.length + 1) : lesson.id, written = pack.lessons.find(l => l.id === lessonId); if (!written) return { ok: false, error: '在課程包裡找不到這個動作。' };
      // The step that is on now: by the lesson's own times where it was written in steps, else by its spoken lines.
      const starts = lesson.stepsAt ? lesson.stepsAt.map(([from]) => from) : lesson.guidance.map(([from]) => from), n = Math.max(0, starts.findLastIndex(from => from <= time + 1e-6));
      // Joint turns alone go on top of the pose there is; with a place among them the pose is written whole, as she stands now.
      const at = Math.min(n, written.steps.length - 1), person = m => (lesson.side ? m : mirrorMotion(m)), whole = draft.list.some(a => a.part) ? writePose(person(draft.on(coachMotionAt(lesson.id, time), lesson.id, time))) : null;
      const steps = whole ? [] : lesson.side ? draft.list : mirrorAdjust(draft.list), changed = movePose(pack, lessonId, at, steps, whole);
      if (mode === 'replace') { if (!COURSE.pack) return { ok: false, error: '這堂課是程式寫的，不能直接換掉。用 mode new 存成新的一堂，舊的也會留著。' }; }
      else {
        if (!name?.trim() || !id?.trim()) return { ok: false, error: '存成新課要寫 name（課程名稱）和 pack（新的 id）。' };
        Object.assign(pack, { id: id.trim(), name: name.trim(), lessons: [written], courses: [{ id: 'course', name: name.trim(), lessons: [lessonId] }] });
      }
      const all = JSON.stringify(pack), r = packs.whole(all); if (!r.ok) return r; draft.clear();
      return { ...r, data: { ...r.data, lesson: written.name, steps_changed: changed } };
    },
  };
}
