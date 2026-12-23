// The way out of a level onto the map: the screen darkens, the venue goes, the town comes, and she is put at the
// door she came in by. That takes about a second, and who asks for a place in it ("去第 3 關" right after "回地圖") is
// answered 好 — so the place is kept here and she walks there once she stands on the street (issue 832: the walk was
// given at once and lost when she was put at the door).
/** leave(by): out of the level she is in; false: she is in none. */
export function createWayOut({ leave = () => false } = {}) {
  let out = false, next = null, from = null;
  return {
    get out() { return out; },
    /** The screen begins to darken, out of level `level` (undefined: the one begun before, cut off in its dark by a newer step) → that level. */
    begin(level) { out = true; if (level !== undefined) from = level; return from; },
    /** Where to go once she is out: a level's id, a chapter, or null for nowhere. The last one asked counts. */
    ask(place) { next = place; return true; },
    /** 回地圖, pressed or said, in a level or on the way out of one: the one way. On the way out, where she was to go from there is called off. → false: she is in neither. */
    toMap(by) { if (!out) return leave(by); next = null; return true; },
    /** She stands on the street: where to now (or null). */
    end() { const place = next; out = false; next = null; from = null; return place; },
  };
}
