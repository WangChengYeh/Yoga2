// The way out of a level onto the map: the screen darkens, the venue goes, the town comes, and she is put at the
// door she came in by. That takes about a second, and who asks for a place in it ("去第 3 關" right after "回地圖") is
// answered 好 — so the place is kept here and she walks there once she stands on the street (issue 832: the walk was
// given at once and lost when she was put at the door).
export function createWayOut() {
  let out = false, next = null;
  return {
    get out() { return out; },
    /** The screen begins to darken. */
    begin() { out = true; },
    /** Where to go once she is out: a level's id, a chapter, or null for nowhere. The last one asked counts. */
    ask(place) { next = place; return true; },
    /** She stands on the street: where to now (or null). */
    end() { const place = next; out = false; next = null; return place; },
  };
}
