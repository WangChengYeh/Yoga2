// issue 2808: the Android app's line to the relay (CloudLink.java, docs/REMOTE.md 「經過哪裡」), run against a relay of the test's own, with the Android SDK's own org.json where that is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ANDROID_JAVA as MAIN, javaTest } from './helpers/java.js';

const RELEASE = MAIN.replace('/main/', '/release/');
const sources = join(process.env.ANDROID_HOME || join(homedir(), 'Library/Android/sdk'), 'sources'), json = existsSync(sources) ? readdirSync(sources).map(v => join(sources, v, 'org/json')).filter(existsSync).at(-1) : null;
test('issue 2808: Android and the relay: a key by itself, nothing done twice or too late, a reason instead of 503, taken over once and not fought for, deleted whole', { skip: json ? false : 'no Android SDK sources (org.json)' }, t => {
  const said = javaTest(t, 'CloudLink', { source: [...['CloudLink', 'HostLine', 'AppHead', 'RemoteGuard'].map(n => `${MAIN}${n}.java`), `${RELEASE}OwnHost.java`, 'tests/java/HostLineTest.java', ...['JSON', 'JSONArray', 'JSONException', 'JSONObject', 'JSONStringer', 'JSONTokener'].map(n => join(json, `${n}.java`))],
    stubs: { 'android.compat.annotation.UnsupportedAppUsage': 'public @interface UnsupportedAppUsage { }', 'android.annotation.SystemApi': 'public @interface SystemApi { enum Client { MODULE_LIBRARIES } Client client(); }',
      ...Object.fromEntries(['NonNull', 'Nullable'].map(n => [`libcore.util.${n}`, `@java.lang.annotation.Target({java.lang.annotation.ElementType.TYPE_USE, java.lang.annotation.ElementType.METHOD, java.lang.annotation.ElementType.PARAMETER}) public @interface ${n} { }`])) } });
  if (said !== null) assert.equal(said, 'ok');
});
