// 哲學課堂 inside: a stoa in the agora of Athens, where Socrates asked his questions: a marble floor, a colonnade behind her, the
// Acropolis and its temple on the hill beyond, an olive tree, stone benches, amphorae, a board with the question of the day.
import { place } from '../show-kit/place.js?v=0.20.116';

export default {
  id: 'philosophy', name: '哲學課堂',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'philosophy' });
    p.air(0xfff8ec, 0xc9b48e, 1.2); p.sun(0xfff1d8, 1.5, [4, 7, 5], 7);
    // Not lighter: under the coach's own lights pale tiles are all white and her shadow is gone.
    p.floor(p.texture('tiles', 0x938e83, { second: 0x857d6f, repeat: [60, 60] }), [160, 160]);
    // The stoa behind her: a back wall, a row of columns, the beam on them.
    p.box(0xe8dfcc, [14, 4.2, .3], [0, 2.1, -4.2]);
    for (let i = 0; i < 9; i++) { const x = -6 + i * 1.5; p.post(0xf4efe4, .2, 3.6, [x, 1.8, -3.2]); p.box(0xddd4c2, [.55, .14, .55], [x, 3.65, -3.2]); p.box(0xddd4c2, [.5, .1, .5], [x, .05, -3.2]); }
    p.box(0xf1ebde, [13.5, .4, 1.4], [0, 3.92, -3.6]); p.box(0xb86a4a, [13.8, .12, 1.6], [0, 4.18, -3.6]);
    // The Acropolis beyond the wall: a rock, a temple on it.
    p.box(0xc8b48c, [9, 2.4, 3], [-2, 5.2, -14], { roughness: 1 }); p.box(0xf3eee2, [4.2, .25, 2], [-2, 6.55, -14]);
    for (let i = 0; i < 8; i++) p.post(0xf3eee2, .09, 1.3, [-3.9 + i * .54, 7.3, -13.2]); p.box(0xf3eee2, [4.4, .3, 2], [-2, 8.05, -14]);
    // The question of the day, on a board by the colonnade.
    p.box(0x6b5a44, [2.4, 1.3, .08], [1.45, 1.9, -2.9]); p.box(0x2f3d36, [2.2, 1.1, .02], [1.45, 1.9, -2.85]);
    p.sign('什麼是正義？', [1.9, .36], [1.45, 2.1, -2.83], { color: '#2f3d36', ink: '#f4f1e6' }); p.sign('認識你自己', [1.6, .26], [1.45, 1.65, -2.83], { color: '#2f3d36', ink: '#e8e0b8' });
    // An olive tree, stone benches where the young men sat and listened, amphorae.
    p.post(0x6b5236, .1, 1.6, [-2.4, .8, -2.2]); for (const [x, y, z, r] of [[-2.4, 1.9, -2.2, .7], [-1.9, 1.7, -1.9, .5], [-2.8, 1.75, -2.5, .5]]) p.ball(0x7d8f5a, r, [x, y, z]);
    for (const [x, z, turn] of [[-2.6, 1.2, 20], [2.6, 1.2, -20], [-3.4, 2.8, 15], [3.4, 2.8, -15]]) { p.box(0xe6ddcb, [1.6, .12, .45], [x, .45, z], { turn: [0, turn, 0] }); for (const dx of [-.6, .6]) p.box(0xd8ccb6, [.2, .4, .4], [x + dx * Math.cos(turn * Math.PI / 180), .2, z - dx * Math.sin(turn * Math.PI / 180)]); }
    for (const [x, z] of [[4.2, -2.4], [4.6, -2.0], [-4.6, -2.6]]) { p.ball(0xb5653e, .22, [x, .32, z]).scale.y = 1.4; p.post(0xb5653e, .07, .22, [x, .68, z]); }
    p.sign('哲學課堂', [1.1, .36], [.75, 3.35, -4.03], { color: '#8a6a3a', glow: true });
    return p.done({ sky: 0xbfe0f4 });
  },
};
