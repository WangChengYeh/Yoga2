// 寵物店 inside (issue 1220): a bright shop: shelves of food and toys, a cat tree, round beds, and the town's pets sitting about, a dog
// among the cats, so one sees what a pet of one's own will look like.
import { place } from '../show-kit/place.js?v=0.20.105';
import { kittens } from '../show-kit/kitten.js?v=0.20.105';

export default {
  id: 'pets', name: '寵物店',
  async build({ THREE, quality }) {
    const p = place({ THREE, quality, name: 'pets' });
    p.air(0xffffff, 0xd8c8b4, 1.3); p.sun(0xfff1dc, 1.4, [3, 6, 5], 5);
    p.floor(0xd9b48c, [160, 160], { roughness: .75 });
    p.box(0xfff3e4, [14, 5, .2], [0, 2.5, -2.6]); for (const s of [-1, 1]) p.box(0xfbe8d6, [.2, 5, 14], [s * 4.6, 2.5, 1]);
    // Shelves along the back wall: tins and bags in bright colours, balls of yarn.
    for (const y of [.7, 1.35, 2]) p.box(0xb98552, [3, .06, .45], [-2.4, y, -2.3]);
    const goods = [0xe8833a, 0x3c8dc8, 0xf2c14e, 0x5bb36a, 0xe0607e];
    for (const [r, y] of [[0, .7], [1, 1.35], [2, 2]]) for (let i = 0; i < 5; i++) p.box(goods[(i + r) % 5], [.36, .34, .3], [-3.6 + i * .6, y + .2, -2.3]);
    for (const [x, c] of [[1.3, 0xff8fb0], [1.7, 0x8fc8ff], [2.1, 0xffd56b]]) p.ball(c, .13, [x, .92, -2.25]);
    p.box(0xb98552, [1.4, .06, .45], [1.7, .78, -2.3]);
    // A cat tree: posts wrapped in rope, round platforms, a hanging ball.
    p.post(0xd8c39a, .07, 1.9, [3.2, .95, -1.4]); p.post(0xd8c39a, .06, 1.1, [3.75, .55, -1]);
    for (const [x, y, z, r] of [[3.2, .9, -1.4, .4], [3.2, 1.9, -1.4, .35], [3.75, 1.1, -1, .3]]) p.box(0x8b6a4e, [r * 2, .07, r * 2], [x, y, z]);
    p.ball(0xff6f61, .07, [3.45, 1.55, -1.4]);
    // Round beds on the floor.
    for (const [x, z, c] of [[-1.9, .4, 0xf6a6b2], [1.9, .6, 0x9cc9e8]]) { p.rounded(c, [.95, .16, .8], .07, [x, .08, z]); p.rounded(0xfff6ea, [.66, .06, .54], .03, [x, .15, z]); }
    // The counter by the door, with a bowl of treats.
    p.box(0xe8833a, [1.6, .9, .6], [-3.3, .45, 1.6]); p.box(0xfff1df, [1.7, .06, .7], [-3.3, .93, 1.6]); p.rounded(0x6fb3d9, [.3, .1, .3], .04, [-3.0, 1.01, 1.6]);
    // The pets: cats, and a dog among them.
    const pets = kittens([
      { look: 'orange', doing: 'sleep', at: [-1.9, .1, .4], size: 1.8, turn: 30 },
      { look: 'black', doing: 'sit', at: [3.2, .93, -1.4], size: 1.4, turn: -30 },
      { look: { fur: 0xd98c4a, dark: 0xa8612e, light: 0xfaf0e0 }, kind: 'dog', doing: 'sit', at: [1.9, .12, .6], size: 2, turn: -25 },
      { look: { fur: 0xf4f1ec, dark: 0x9a8a7a, light: 0xffffff }, kind: 'dog', doing: 'sit', at: [-1.3, 0, -1.95], size: 1.7, turn: 15 },
      { look: 'grey', doing: 'sit', at: [.9, 0, -1.6], size: 1.6, turn: -10 },
    ]);
    p.group.add(pets.group);
    p.sign('寵物店', [1.6, .42], [0, 2.8, -2.4], { color: '#e8833a', glow: true });
    return { ...p.done({ sky: 0xfff6ee, update: t => pets.update(t) }) };
  },
};
