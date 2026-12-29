// The numbers of today's Luna at every place and hold, tests/helpers/luna-now.json, for holding a new GLB against her (WORSE in bent-body.js; issue 2949).
// scripts/bent-body.mjs --write puts a new Luna's own there, with what got worse from the one before: tests/luna-now.test.js wants that list empty.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { worse } from './bent-body.js';

export const NOW = 'tests/helpers/luna-now.json';
export const recorded = () => JSON.parse(readFileSync(NOW, 'utf8'));
/** The Luna a new one takes the place of: main's, as git has it (while a new one is worked on, the file here is already hers), else the file here. */
export function before() { try { return JSON.parse(execFileSync('git', ['show', `origin/main:${NOW}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return recorded(); } }
/** What is clearly worse than today's Luna, in a GLB of this SHA-256 with these places. Nothing to say of her own file. */
export const worseThanNow = (sha, places, was = before()) => (was.sha256 === sha ? [] : worse(was.places, places));
