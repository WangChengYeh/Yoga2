// The Android app's pure Java classes are compiled and run by the unit tests (#1787: thirteen test files each wrote their
// own JDK path and javac call). No JDK: the test is skipped, as before.
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tempDir } from './temp-dir.js';

export const JAVA_HOME = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
export const javaTool = name => join(JAVA_HOME, 'bin', name);
export const hasJdk = () => existsSync(javaTool('javac'));
export const ANDROID_JAVA = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/';

/** Compiles the app's <name>.java with tests/java/<name>Test.java, runs <name>Test and returns what it printed (trimmed);
 *  null, with the test skipped, when there is no JDK. */
export function javaTest(t, name, { source = `${ANDROID_JAVA}${name}.java`, args = [] } = {}) {
  if (!hasJdk()) { t.skip('no JDK'); return null; }
  const out = tempDir(`java-${name}-`);
  execFileSync(javaTool('javac'), ['-d', out, source, `tests/java/${name}Test.java`]);
  return execFileSync(javaTool('java'), ['-cp', out, `io.github.wangchengyeh.yoga2.${name}Test`, ...args]).toString().trim();
}
