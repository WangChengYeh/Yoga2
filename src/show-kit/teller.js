// How a told story's lines are written on the screen, together with her voice (show-kit/play.js uses it).
// Lines are written out slowly and stay a while (gkmike, pull request 742: 「台詞消失太快，要慢慢吐字停留一陣子再消失」).
// In English a line is written in English from its first letter (half a Chinese sentence has no English), three letters in the time of one character.
import { english, isChinese, tr } from '../devices/language/index.js?v=0.20.136';
const lettersOf = text => (english() && !isChinese(text.join('')) ? 3 : 1);
export const linesOf = lines => lines.map(({ text: words, who, silent }) => { const text = [...tr(words)], many = lettersOf(text), n = text.length / many, type = Math.max(.07, Math.min(.11, .118 - n * .0016)) / many; return { text, many, who: who || 'narrator', silent, type, lasts: text.length * type + Math.max(1.7, Math.min(2.6, 1.35 + n * .042)) }; });
// The voice and the words go together (issue 778, 「語音與文字對不起來」): each line is said when its turn comes, is written as she
// says it (SPOKEN seconds a character), stands whole when she has said it, and only then the next one comes. Without a voice
// (off, or it does not start in LATE seconds) the lines go by their own time, as above, and never faster than she says them.
const SPOKEN = .2, LATE = 2.5, AFTER = .45;
export function teller(lines, voice) {
  let i = -1, from = 0, wrote = 0, heard = null, over = null, spoken = false, end = null, before = '';
  const next = e => { i++; from = e; wrote = null; over = null; const l = lines[i]; if (!l) { if (!spoken) heard?.drop?.(); end = e; return; } if (!spoken) heard?.drop?.(); /* it never began: the next one has its turn */ heard = l.silent ? null : voice?.(l.text.join('')) || null; spoken = false; };
  return {
    get end() { return end; },
    /** The words on the screen at this second of the act. */
    at(e) {
      if (i < 0) next(0);
      for (let turns = 0; end == null && turns < 99; turns++) {
        const l = lines[i], state = heard?.state || 'over';
        if (state === 'speaking') spoken = true;
        if (wrote == null) { if (state === 'waiting' && e - from < LATE) return before; wrote = spoken || state === 'waiting' ? e : from; }
        if (spoken && state === 'over' && over == null) over = e;
        // With the sound off a line has as long as she would take to say it: a long one was gone in about half of that (9 characters a second).
        const least = wrote + l.lasts, until = spoken ? (over == null ? Infinity : Math.max(least, over + AFTER)) : Math.max(least, wrote + l.text.length * SPOKEN / l.many + AFTER);
        if (e < until) return told(l, e - wrote, spoken && over == null ? SPOKEN / l.many : spoken ? 1e-6 : l.type);
        before = told(l, 1, 1e-6); next(until);
      }
      return '';
    },
  };
}
const told = (line, e, type) => { const { text, who } = line, n = line.n = Math.max(line.n || 0, Math.ceil(e / type)), words = text.slice(0, n).join(''); return who === 'luna' ? `Luna：「${words}${n >= text.length ? '」' : ''}` : words; };
