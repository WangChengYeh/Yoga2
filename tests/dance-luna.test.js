import test from 'node:test';
import { dancesOnTheFloor } from './helpers/dance-floor.js';

// docs/DANCE.md: Luna dances with the real model, the real rig and the real choreography (split with dance-luna-more.test.js to stay well under GitHub's 8 s limit).
test('issue 227: Luna, every dance: a foot that stands does not slide, no sole goes through the floor, hands meet at a clap, no joint flips', () => dancesOnTheFloor('luna', 0));
