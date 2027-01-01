// What the person changed of the camera, kept in one place (issue 305: 「把程式的調整加上人的調整，手指上滑是調多少，zoom in
// 多少，人的調整換場景時就歸零」; issue 710: 「人的調整是累積的…換場景的時候要 reset 人的設定值」): degrees turned, degrees up, times
// the distance. The fingers (devices/touch) and the spoken commands (「近一點」) change this value and nothing else; the stage
// camera lays it over the shot of whoever has the camera (round-eyes.js). Nobody keeps a copy.
export const REACH_TIMES = Object.freeze({ min: 0.5 /* up to twice as close: 「都可以再zoom in 一點」 (2026-12-14) */, max: 4 });

export function createPersonAdjust() {
  let value = { turnDeg: 0, upDeg: 0, zoom: 1 }, shownUp = null, reach = REACH_TIMES, edits = 0, held = null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), turned = deg => (((deg + 180) % 360) + 360) % 360 - 180;
  return {
    get value() { return { ...value }; },
    get none() { return !held && !value.turnDeg && !value.upDeg && value.zoom === 1; },
    /** How often it was changed (a new scene is not a change). */
    get edits() { return edits; },
    /** A shot asked for in words or numbers (held-shot.js), in the place of the program's own; fingers go on from it. null: the program's again. */
    get held() { return held; },
    hold(shot) { held = shot; value = { turnDeg: 0, upDeg: 0, zoom: 1 }; shownUp = null; reach = REACH_TIMES; edits++; },
    /** Are fingers on the picture now? (devices/touch says it.) */
    touching: false,
    /** A bit more on top of what is there. zoom multiplies, as far as the place allows. */
    add({ turnDeg = 0, upDeg = 0, zoom = 1 } = {}) {
      // A shot near its highest or lowest shows less than was asked; the next swipe goes on from what is seen, so
      // a swipe back answers at once.
      const up = shownUp ?? value.upDeg, far = clamp(clamp(value.zoom, reach.min, reach.max) * zoom, reach.min, reach.max);
      value = { turnDeg: turned(value.turnDeg + turnDeg), upDeg: upDeg ? up + upDeg : value.upDeg, zoom: zoom === 1 ? value.zoom : far };
      if (upDeg) shownUp = null; edits++;
      return this.value;
    },
    /** A command says where the camera goes (round-eyes.js changeTo). */
    set(change) { held = null; value = { ...value, ...change }; value.turnDeg = turned(value.turnDeg); shownUp = null; edits++; },
    /** The stage camera: how much of upDeg is to be seen, and how near and far (times the place's own distance) it goes here. */
    showed(upDeg, times = REACH_TIMES) { shownUp = upDeg; reach = times; },
    /** The camera goes no farther round her here than this (laid's round): the value stops there, so that a swipe back answers at once. Not a change of the person's. */
    stopsAt(turnDeg) { value = { ...value, turnDeg }; },
    /** The shot they turned is over (a camera that cuts from shot to shot): the next one is its maker's, as near as they went. */
    endTurn() { value = { ...value, turnDeg: 0, upDeg: 0 }; shownUp = null; },
    /** Put aside for a while (a kitten's own shot, a check's own drag): zero now; the returned function puts it back as it was. */
    aside() { const was = { ...value }, shot = held; held = null; value = { turnDeg: 0, upDeg: 0, zoom: 1 }; shownUp = null; return () => { value = was; held = shot; shownUp = null; }; },
    /** A new scene (stageCamera.scene, the one rule), or a double tap. */
    reset() { held = null; value = { turnDeg: 0, upDeg: 0, zoom: 1 }; shownUp = null; reach = REACH_TIMES; },
  };
}
