import test from 'node:test';
import { dancesOnTheFloor } from './helpers/dance-floor.js';

// docs/DANCE.md: 阿中 dances with the real model, the real rig and the real choreography.
test('issue 227: 阿中, every dance: a foot that stands does not slide, no sole goes through the floor, hands meet at a clap, no joint flips', () => dancesOnTheFloor('man'));
