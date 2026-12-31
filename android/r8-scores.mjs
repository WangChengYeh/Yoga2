// How much of the Android app's code R8 shrank, optimized and renamed, from the r8.json that it leaves in the AAB (stdin).
// Google Play reads the same file; from 2027-02-15 an app with more than 10 MB of code needs 25 % in each
// (support.google.com/googleplay/android-developer/answer/18852573). Used by android/package.sh, which stops when one is too low.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** A little above Google's 25, so a new library's keep rule is noticed before Google notices it. */
export const LEAST = 30;
const NAMES = { shrunk: 'noShrinkingPercentage', optimized: 'noOptimizationPercentage', renamed: 'noObfuscationPercentage' };

/** {shrunk, optimized, renamed} in percent. R8 writes down the share that it had to leave alone. */
export function scores(text) {
  if (!text.trim()) throw new Error('no r8.json in the AAB: it was made without R8 (minifyEnabled)');
  const stats = JSON.parse(text).stats ?? {};
  return Object.fromEntries(Object.entries(NAMES).map(([name, key]) => {
    if (typeof stats[key] !== 'number') throw new Error(`r8.json has no ${key}`);
    return [name, Math.round((100 - stats[key]) * 10) / 10];
  }));
}
export const tooLow = found => Object.entries(found).filter(([, percent]) => percent < LEAST).map(([name]) => name);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const found = scores(readFileSync(0, 'utf8')), low = tooLow(found);
    console.log(`R8: ${Object.entries(found).map(([name, percent]) => `${name} ${percent} %`).join(', ')}`);
    if (low.length) throw new Error(`${low.join(', ')} under ${LEAST} % (Google Play wants 25 %): narrower rules in android/app/proguard-rules.pro`);
  } catch (e) { console.error(`FAIL: ${e.message}`); process.exit(1); }
}
