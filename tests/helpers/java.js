// The Android app's pure Java classes are compiled and run by the unit tests (#1787: thirteen test files each wrote their
// own JDK path and javac call). No JDK: the test is skipped, as before.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tempDir } from './temp-dir.js';

export const JAVA_HOME = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
export const javaTool = name => join(JAVA_HOME, 'bin', name);
export const hasJdk = () => existsSync(javaTool('javac'));
export const ANDROID_JAVA = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/';

/** Compiles the app's <name>.java with tests/java/<name>Test.java, runs <name>Test and returns what it printed (trimmed);
 *  null, with the test skipped, when there is no JDK. source: one file or several; stubs: { 'android.os.Handler': its code }, the
 *  part of Android they call, for the classes that are not plain Java. */
export function javaTest(t, name, { source = `${ANDROID_JAVA}${name}.java`, args = [], stubs = {} } = {}) {
  if (!hasJdk()) { t.skip('no JDK'); return null; }
  const out = tempDir(`java-${name}-`), files = Object.entries(stubs).map(([type, code]) => { const file = join(out, 'src', `${type.replaceAll('.', '/')}.java`); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `package ${type.slice(0, type.lastIndexOf('.'))};\n${code}\n`); return file; });
  execFileSync(javaTool('javac'), ['-nowarn', '-d', out, ...files, ...[source].flat(), `tests/java/${name}Test.java`]);
  return execFileSync(javaTool('java'), ['-cp', out, `io.github.wangchengyeh.yoga2.${name}Test`, ...args]).toString().trim();
}
