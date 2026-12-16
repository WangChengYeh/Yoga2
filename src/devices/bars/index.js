// 上下兩列 (docs/MODULES.md, the person 2026-12-15: 「GUI，就是上下兩列也是 device」): the screen the person reads is a
// device of its own, like the microphone or the sound. It has two bars and nothing else; each thing shown in them
// has one named place here. The layers above write to a place by its name: they do not look the elements up, and
// nothing new is put over the 3D. A new thing to show is a new place in one of the two bars.
//   top bar     scores   the two numbers of the yoga lesson (在鏡頭, 像教練), read from the mat a metre away.
//                        Only the yoga lesson has them: outside it the place is free for something else.
//               (the devices' pictures, the way out and the menu are the top bar's own buttons)
//   bottom bar  caption  the message line: a show's subtitle and banner
//               barTitle what the bar is about (課程, or 第 N 關 in a level's lesson)
//               hint     the lesson's hint line and its numbers (hint.js draws it 4 times a second)
import { el } from '../display/dom.js?v=0.17.101';

const text = (document, id) => {
  const node = () => el(document, id);
  return {
    /** Shows the text; writes only when it changed. */
    set(value) { const n = node(); if (!n) return; const t = String(value || ''); if (n.textContent !== t) n.textContent = t; return t; },
    get value() { return node()?.textContent || ''; },
    node,
  };
};
const LEVEL = v => (v === null || v === undefined ? 'none' : v >= 7 ? 'good' : v >= 4 ? 'mid' : 'low');

const made = new WeakMap();
/** The bars of this page (one object per page: every layer writes to the same places). */
export function createBars(document) {
  if (made.has(document)) return made.get(document);
  const caption = text(document, 'show-caption'), barTitle = text(document, 'stage-course-tag');
  let wanted = () => true, last = null;
  const drawScores = () => {
    const box = el(document, 'pose-digits'); if (!box) return;
    const show = Boolean(last) && Boolean(wanted());
    if (box.hidden !== !show) box.hidden = !show;
    if (!show) return;
    for (const [id, v] of [['pose-digit-frame', last.inFrame], ['pose-digit-match', last.match]]) {
      const n = el(document, id); if (!n) continue;
      const t = v === null || v === undefined ? '–' : String(v);
      if (n.textContent !== t) n.textContent = t;
      n.dataset.level = LEVEL(v);
    }
  };
  const bars = {
    scores: {
      /** { inFrame, match } as 0–9 (null: no number yet); null: no scores, the place is empty. */
      set(scores) { last = scores || null; drawScores(); },
      /** when(() => boolean): the place holds the scores only while this says so (the yoga lesson). */
      when(fn) { wanted = fn; drawScores(); },
      /** The answer of when() may have changed. */
      refresh: drawScores,
      get shown() { const box = el(document, 'pose-digits'); return Boolean(box && !box.hidden); },
    },
    caption: { ...caption, set(value) { const n = caption.node(); if (!n) return; const t = caption.set(value); n.hidden = !t; }, hide() { const n = caption.node(); if (n) n.hidden = true; } },
    barTitle: { set: value => barTitle.set(value || '課程'), get value() { return barTitle.value; } },
    // The hint (hint.js): its box, the line and the numbers under it.
    hint: { box: () => el(document, 'stage-hint'), message: () => el(document, 'stage-hint-message'), values: () => el(document, 'stage-hint-values') },
  };
  made.set(document, bars);
  return bars;
}
/** The old name of the same thing. */
export const createSlots = createBars;
