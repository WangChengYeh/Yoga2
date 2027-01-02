// Every other style here, the rest in dance-frame.test.js: all in one file take over GitHub's 8 s.
import test from 'node:test';
import { inPicture } from './helpers/dance-frame.js';

test('issue 227: on an upright phone her hands and feet are in the picture while she dances: the other styles', () => inPicture(1));
