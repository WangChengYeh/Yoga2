import test from 'node:test';
import { looksRight } from './helpers/looks-lists.js';

// The two whose heads are wider than their shoulders: tests/looks.test.js, which says what this is, goes on here.
for (const who of ['orange', 'da-fei-yu']) test(`issue 3035: ${who} looks right in every pose the lessons, the shows and the songs name`, () => looksRight(who));
