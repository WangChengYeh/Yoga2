// 上下兩列 (docs/MODULES.md, the person 2026-12-15: 「GUI，就是上下兩列也是 device」): the screen the person reads is a
// device of its own, like the microphone or the sound. It has two bars and nothing else; each thing shown in them
// has one named place here. The layers above write to a place by its name: they do not look the elements up, and
// nothing new is put over the 3D. A new thing to show is a new place in one of the two bars.
//   top bar     scores   the two numbers of the yoga lesson (在鏡頭, 像教練), read from the mat a metre away.
//                        Only the yoga lesson has them: outside it the place is free for something else.
//               (the devices' pictures, the way out and the menu are the top bar's own buttons)
//   bottom bar  caption  the message line: a show's subtitle and banner
//               barTitle what the bar is about (課程, or 第 N 關 in a level's lesson)
//               choices  what is asked in a show that asks, how full the meters are, and the choices as buttons. It opens
//                        upwards out of the bar while a choice is waited for, and is gone while she acts
//               hint     the lesson's hint line and its numbers (hint.js draws it 4 times a second)
import { sourceText } from '../language/index.js?v=0.21.31';
import { el } from '../display/dom.js?v=0.21.31';

const text = (document, id) => {
  const node = () => el(document, id);
  return {
    /** Shows the text; writes only when it changed. */
    set(value) { const n = node(); if (!n) return; const t = String(value || ''); if (sourceText(n) !== t) n.textContent = t; return t; },
    get value() { return node()?.textContent || ''; },
    node,
  };
};
const LEVEL = v => (v === null || v === undefined ? 'none' : v >= 7 ? 'good' : v >= 4 ? 'mid' : 'low');

const made = new WeakMap();
/** The line of words on the bar now: the show's, or the lesson's. */
export const barWords = (document, show) => el(document, show ? 'show-caption' : 'stage-hint-message')?.textContent?.trim() || '';
/** The bars of this page (one object per page: every layer writes to the same places). */
export function createBars(document) {
  if (made.has(document)) return made.get(document);
  const caption = text(document, 'show-caption'), barTitle = text(document, 'stage-course-tag');
  let wanted = () => true, last = null;
  const at = { box: null, place: '', line: '', rest: '', moved: false }; // the choice box: what it shows, and whether a hand has scrolled it since the last press
  const drawScores = () => {
    const box = el(document, 'pose-digits'); if (!box) return;
    const show = Boolean(last) && Boolean(wanted());
    if (box.hidden !== !show) box.hidden = !show;
    if (!show) return;
    for (const [id, v] of [['pose-digit-frame', last.inFrame], ['pose-digit-match', last.match]]) {
      const n = el(document, id); if (!n) continue;
      const t = last.wrong ? 'X' : v === null || v === undefined ? '–' : String(v);
      if (sourceText(n) !== t) n.textContent = t;
      n.dataset.level = last.wrong ? 'wrong' : LEVEL(v);
    }
    const says = last.wrong ? '姿勢不對，沒有分數' : '在鏡頭與像教練的分數，0 到 9'; if (box.getAttribute?.('aria-label') !== says) box.setAttribute?.('aria-label', says);
  };
  const bars = {
    /** How many px of the picture (its element) the level's bottom bar lies over, with the message line that an upright phone has on top of it
     *  (style.css draws it as the bar's ::before; her feet were under it, issue 2070). */
    covers(picture) {
      const panel = el(document, 'level-panel'), box = panel?.getBoundingClientRect?.(), at = picture?.getBoundingClientRect?.(); if (!box?.height || !at?.height || box.top < at.top + at.height / 2) return 0;
      const line = document.defaultView?.getComputedStyle?.(panel, '::before'), over = line && line.content !== 'none' ? parseFloat(line.height) || 0 : 0;
      return Math.max(0, Math.round(at.bottom - box.top + over));
    },
    /** How many px of the picture, from its top, the row of buttons takes: more where the phone's clock or its notch pushes them down (Android; issue 2133). */
    above(picture) {
      const box = el(document, 'camera-toggle')?.getBoundingClientRect?.(), at = picture?.getBoundingClientRect?.(); if (!box?.height || !at?.height || box.bottom > at.top + at.height / 2) return 0;
      return Math.max(0, Math.round(box.bottom - at.top));
    },
    /** How many px of the picture, from its bottom, the card of choices of an upright phone reaches up. 0 while the person types in it: the keyboard has pushed it up. */
    cardUnder(picture) {
      const box = el(document, 'show-choices')?.getBoundingClientRect?.(), at = picture?.getBoundingClientRect?.(); if (!box?.height || !at?.height || document.documentElement?.dataset?.keyboard !== undefined) return 0;
      return Math.max(0, Math.round(at.bottom - box.top));
    },
    /** How many px at the picture's right the card of choices lies over: a room's, on a wide screen; 0 where it lies across the bottom, or is not there. */
    cardBeside(picture) {
      const box = el(document, 'show-choices')?.getBoundingClientRect?.(), at = picture?.getBoundingClientRect?.(); if (!box?.width || !at?.width || box.left < at.left + at.width * .4) return 0;
      return Math.max(0, Math.round(at.right - box.left));
    },
    scores: {
      /** { inFrame, match } as 0–9 (null: no number yet); wrong: the pose is wrong, a red X for each (issue 2614); null: no scores, the place is empty. */
      set(scores) { last = scores || null; drawScores(); },
      /** when(() => boolean): the place holds the scores only while this says so (the yoga lesson). */
      when(fn) { wanted = fn; drawScores(); },
      /** The answer of when() may have changed. */
      refresh: drawScores,
      get shown() { const box = el(document, 'pose-digits'); return Boolean(box && !box.hidden); },
    },
    caption: { ...caption, set(value) { const n = caption.node(); if (!n) return; const t = caption.set(value); n.hidden = !t; }, hide() { const n = caption.node(); if (n) n.hidden = true; } },
    // { ask, warning?, meters: [{ id, name, value, max, min? }], options: [{ index, text, side, lacks, lesson, picture? }], note,
    //   list: [{ name, hint, won }]: what can be won, told: where what is typed goes, a line under that box, write: the example in a box to type in, when it listens for words
    //   (issue 1056: the mic off, 「請直接說或打字」 had nowhere to type) } or null: nothing asked. What is typed is said (wrote).
    choices: {
      set(asked, pick = () => {}, wrote = () => {}) {
        const box = el(document, 'show-choices'); if (!box) return;
        if (at.box !== box) { at.box = box; for (const name of ['touchmove', 'wheel']) box.addEventListener?.(name, () => { at.moved = true; }, { passive: true }); for (const name of ['click', 'submit']) box.addEventListener?.(name, () => { at.moved = false; }, true); }
        const key = asked ? JSON.stringify(asked) : ''; if (box.dataset.asked === key) return; box.dataset.asked = key;
        box.hidden = !asked; if (!asked) { at.rest = ''; return; }
        // What a press brought is at the top: a list scrolled down goes there (issue 2107). A new picture lower down leaves it, and so does a line
        // that changes by itself (a download's megabytes) while a hand has moved the list since the last press.
        const place = JSON.stringify([asked.ask, asked.write]), line = asked.warning || '', up = () => { if (at.place !== place || at.line !== line && !at.moved) box.scrollTop = 0; at.place = place; at.line = line; };
        // Only the line's words are new: the buttons stay the same ones, or a press begun on one never ends on it.
        const rest = JSON.stringify({ ...asked, warning: Boolean(line) }), words = at.rest === rest && line ? box.querySelector?.('.choice-warning') : null; at.rest = rest; if (words) { words.textContent = line; up(); return; }
        const make = (tag, name, words) => { const n = document.createElement(tag); n.className = name; if (words != null) n.textContent = words; return n; };
        // The meters stay the same elements from question to question, so a bar is seen to grow or shrink.
        let row = box.children?.[1]; if (!row || row.dataset.of !== asked.meters.map(m => m.id).join()) { row = make('div', 'choice-meters'); row.dataset.of = asked.meters.map(m => m.id).join(); row.append(...asked.meters.map(m => { const n = make('div', 'choice-meter'), fill = make('i', ''), bar = make('b', ''); bar.append(fill); n.append(make('span', '', m.name), bar, make('em', '')); return n; })); }
        const ask = make('p', 'choice-ask', asked.ask); if (asked.note) ask.append(make('small', '', asked.note));
        box.dataset.many = asked.options.length > 3 || asked.meters.length > 3 ? '1' : '';
        const warning = asked.warning ? [make('p', 'choice-warning', asked.warning)] : [], list = (asked.list || []).map(x => { const n = make('p', 'choice-item', x.name); n.dataset.won = x.won ? '1' : ''; n.append(make('small', '', x.hint)); return n; });
        const buttons = asked.options.map(o => {
          const b = make('button', 'choice', o.text); b.type = 'button'; b.dataset.choice = o.index; b.disabled = Boolean(o.lacks); if (o.lesson) b.dataset.lesson = '1';
          const side = o.lacks || o.side; if (side) b.append(make('small', '', side));
          if (o.picture) { const pic = make('img', 'choice-pic'); pic.src = o.picture; pic.alt = ''; b.prepend(pic); } // a small picture to choose by (issue 1084)
          b.addEventListener('click', () => pick(o.index)); return b;
        });
        const form = asked.write ? [make('form', 'choice-write')] : [];
        if (form.length) { const input = make('input', ''); input.placeholder = asked.write; input.maxLength = 500; input.setAttribute('aria-label', asked.write); input.autocomplete = 'off'; const old = box.querySelector?.('.choice-write input'); if (old?.placeholder === asked.write) input.value = old.value; /* half typed, then a photo added: the words stay */ const send = make('button', '', '好了'); send.type = 'submit';
          form[0].append(input, send); form[0].addEventListener('submit', e => { e.preventDefault(); const t = input.value.trim(); input.value = ''; if (t) wrote(t); }); }
        box.replaceChildren(ask, row, ...warning, ...form, ...(asked.told ? [make('p', 'choice-told', asked.told)] : []), ...list, ...buttons);
        up();
        asked.meters.forEach((m, i) => { const [name, bar, n] = row.children[i].children, min = m.min || 0; name.textContent = m.name; n.textContent = String(m.value); const set = () => { bar.children[0].style.width = `${Math.round((m.value - min) / (m.max - min) * 100)}%`; }; (globalThis.requestAnimationFrame || (f => f()))(set); });
      },
    },
    barTitle: { set: value => barTitle.set(value || '課程'), get value() { return barTitle.value; } },
    // The hint (hint.js): its box, the line and the numbers under it.
    hint: { box: () => el(document, 'stage-hint'), message: () => el(document, 'stage-hint-message'), values: () => el(document, 'stage-hint-values') },
  };
  made.set(document, bars);
  return bars;
}
/** The old name of the same thing. */
export const createSlots = createBars;
