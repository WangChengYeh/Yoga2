// 顯示・具名位置 (docs/MODULES.md 「畫面的原則」): the screen has two bars, and each thing shown in them has one named
// place. The layers above write to a place by its name; they do not look the elements up, and nothing new is put
// over the 3D: a new thing to show is a new place here, in one of the two bars.
//   caption    bottom bar, message line: a show's subtitle (and its banner)
//   barTitle   bottom bar, second line: what the bar is about (課程, or 第 N 關 in a level's lesson)
import { el } from './dom.js?v=0.17.66';

const text = (document, id) => {
  const node = () => el(document, id);
  return {
    /** Shows the text; empty hides the place. Writes only when it changed. */
    set(value) { const n = node(); if (!n) return; const t = String(value || ''); if (n.textContent !== t) n.textContent = t; return t; },
    get value() { return node()?.textContent || ''; },
    node,
  };
};

export function createSlots(document) {
  const caption = text(document, 'show-caption'), barTitle = text(document, 'stage-course-tag');
  return {
    caption: { ...caption, set(value) { const n = caption.node(); if (!n) return; const t = caption.set(value); n.hidden = !t; }, hide() { const n = caption.node(); if (n) n.hidden = true; } },
    barTitle: { set: value => barTitle.set(value || '課程'), get value() { return barTitle.value; } },
  };
}
