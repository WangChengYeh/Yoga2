// Every other style here, the rest in dance-luna.test.js: all in one file take over GitHub's 8 s.
import test from 'node:test';
import { dancesOnTheFloor } from './helpers/dance-floor.js';

test('issue 227: Luna, every dance: the other styles keep feet planted and joints clean', () => dancesOnTheFloor('luna', 1));
