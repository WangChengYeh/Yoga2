// 教練的名字 (docs/MODULES.md「一件事一套邏輯」, issue 915): the one way a show, its place and a building of one's own say who
// the coach is. Whoever writes a show writes 「Luna」, as its author does; whoever is the coach now is named in its stead when
// it is shown or said. With Luna nothing changes, not a letter.
// The app does it with everything that a show tells: captions, her lines, questions, choices, endings, place.js's signs.
// A picture that a show or a place draws itself asks: g.fillText(named('LUNA'), x, y).
import { COACHES, coachCalled } from '../coach/model/coaches.js?v=0.20.137';
import { english, tr } from '../devices/language/index.js?v=0.20.137';

const WROTE = COACHES[0].name, CJK = '[\\u3000-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef]';
const HERS = new RegExp(`(?<![A-Za-z])(?:(?<=${CJK}) )?(?:${WROTE}|${WROTE.toUpperCase()})(?: (?=${CJK}))?(?![A-Za-z])`, 'g');

// 「女子摔角」 is hers: with another coach the match is 「摔角」.
const WOMENS = /女子(?=摔角)/g;

/** What the coach is called now: 'Luna', '阿橘', '阿中'; 教練 with a GLB of one's own. */
export const coachName = () => coachCalled();
/** A text, or a list or an object with texts in it, with the coach's name of now where 「Luna」 is written. */
export function named(what) {
  const name = coachName(); if (name === WROTE) return what;
  if (typeof what === 'string' && english()) { const own = what.replace(WOMENS, ''); return new RegExp(HERS.source).test(own) ? tr(own).replace(HERS, () => tr(name)) : own; } // the English is written with Luna's name too
  if (typeof what === 'string') return what.replace(HERS, () => name).replace(WOMENS, '');
  if (Array.isArray(what)) return what.map(named);
  return what && Object.getPrototypeOf(what) === Object.prototype ? Object.fromEntries(Object.entries(what).map(([k, v]) => [k, named(v)])) : what;
}
