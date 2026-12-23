// 瞭望鐵塔 (issue 918): where everything of the tower is, once: the venue builds by it and the show moves by it. Metres.
// She is on the deck's floor, y = 0, all the time: going up, the tower and the town go down past her.
export const HIGH = 26;   // the deck over the street: the whole town, 30 m across, lies under her eyes (issue 924, 「不夠高，這個位置要整個城市都在眼底」)
export const DECK = Object.freeze({ left: -2.1, right: 2.6, back: -2.2, front: 5.6 }); // the glass floor's edges (the camera stands on it too)
// The glass point at the deck's corner towards the town, to stand out on for a photo (issue 925, 「在轉角邊尖可以拍照」):
// where it leaves the deck's two edges, its tip, where she stands, the camera on its legs, and when it flashes.
export const POINT = Object.freeze({ a: [DECK.left, DECK.back + 1.5], b: [DECK.left + 1.5, DECK.back], tip: [DECK.left - 1.2, DECK.back - 1.2], her: [-2.3, -2.4], camera: [-.5, -1.55], flash: 26.6 });
export const LIFT = Object.freeze({ x: -2.88, z: .6, w: 1.36, h: 2.35, up: 6.3, top: 14.6 }); // the cabin; when it leaves and is there
export const DOOR = Object.freeze({ shut: [5.5, 6.1], open: [14.7, 15.3] });
export const SCOPE = Object.freeze({ x: .55, y: 1.38, z: -1.72 });  // the telescope at the railing
export const TOWN_VIEW = Object.freeze({ from: 17.3, to: 22.3, look: [-1.5, -24, -38] }); // five seconds from her own eyes: the whole town, on a phone held upright too; the telescope is not drawn before them
const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
/** How high she is over the street at that second of the show; after it, in the lesson: at the top. */
export const heightAt = second => (second == null ? HIGH : HIGH * ease((second - LIFT.up) / (LIFT.top - LIFT.up)));
/** The cabin's doors: 1 open, 0 shut. */
export const doorAt = second => (second == null ? 1 : second < 10 ? 1 - ease((second - DOOR.shut[0]) / (DOOR.shut[1] - DOOR.shut[0])) : ease((second - DOOR.open[0]) / (DOOR.open[1] - DOOR.open[0])));
