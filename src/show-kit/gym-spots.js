// Where the gym's things stand that a show uses (issue 907: one place for each number). The venue builds them here and
// the show goes to them: a copy of the numbers in the show held the rack's beam while another bar of the rack went
// through her chest (issue 906: 「鐵條跟身體交錯」). Metres; the lesson mat is the origin, the back wall at ROOM.back.
export const ROOM = { x: 6.4, back: -5.2, front: 7.2, top: 4.3 };
// The pull-up rack: its posts (x), its back and front row (z), the beams' height.
export const RACK = Object.freeze({ xs: Object.freeze([-1.75, -0.6, 0.6, 1.75]), z: ROOM.back + 0.55, deep: 0.95, beam: 2.72 });
// Its pull-up bar in the right-hand bay: held OUT in front of the posts, so there is room for her under it and behind it.
const OUT = 0.6;
export const BAR = Object.freeze({ x: (RACK.xs[2] + RACK.xs[3]) / 2, y: 2.4, z: RACK.z + RACK.deep + OUT, r: 0.017, out: OUT, from: RACK.xs[2], to: RACK.xs[3] });
// The two wooden boxes, one on the other.
export const BOX = Object.freeze({ x: -4.75, z: -.1, turn: .35, top: .9 });
