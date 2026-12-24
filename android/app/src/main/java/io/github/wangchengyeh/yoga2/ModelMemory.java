package io.github.wangchengyeh.yoga2;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/** What the app remembers about its AI models between runs (issue 1604: NativeLLM.kt had no test; this is its part that
 *  needs no phone, plain Java, run by tests/native-llm-memory.test.js with javac).
 *  - A model that failed on a backend is kept as file|backend|version and forgotten when the app is updated.
 *  - The model that worked is remembered as file|backend|version, for this version only.
 *  - A model still coming down (a .part file, or a download job) counts as here: its space is already taken (issue 213).
 *  - A load that was under way when the app ended is a failure only when the app ended by itself or was killed for what it used
 *    (issue 1986; issue 1865 cleared the mark when the app is left; a force stop in front of the person passes no such moment).
 *  - A file the person picks on the phone is saved under its own name only: no folder in it. */
final class ModelMemory {
    private ModelMemory() {}

    static String failedKey(String file, String backend, long version) { return file + "|" + backend + "|" + version; }

    /** Does the end of the app, in the middle of a load, count against the model? reason: android.app.ApplicationExitInfo's,
     *  null when the phone kept none. Only an end that someone asked for does not count: 10 user requested (a force stop),
     *  11 user stopped, 8 permission changed, 15 package state changed, 16 package updated. A crash, no memory, a signal,
     *  "other" (this maker's own memory guard) and an unknown end all count: a model that kills the app is not tried for ever. */
    static boolean countsAgainstModel(Integer reason) {
        return reason == null || !(reason == 8 || reason == 10 || reason == 11 || reason == 15 || reason == 16);
    }

    /** The file|backend pairs that failed in this version. */
    static Set<String> failedFor(Collection<String> stored, long version) {
        Set<String> out = new TreeSet<>();
        if (stored == null) return out;
        for (String key : stored) if (key.endsWith("|" + version)) out.add(key.substring(0, key.lastIndexOf('|')));
        return out;
    }

    /** {file, backend} of the model that worked in this version, or null. */
    static String[] remembered(String stored, long version) {
        if (stored == null) return null;
        String[] parts = stored.split("\\|", -1);
        return parts.length == 3 && parts[2].equals(String.valueOf(version)) ? new String[] { parts[0], parts[1] } : null;
    }

    /** The model files here or coming down, sorted, each once: files in the folder (a .part counts as its model) and
     *  download jobs (keys "download.<file>"). */
    static List<String> present(Collection<String> files, Collection<String> prefKeys) {
        Set<String> out = new TreeSet<>();
        if (files != null) for (String f : files) { String name = f.endsWith(".part") ? f.substring(0, f.length() - 5) : f; if (name.endsWith(".litertlm")) out.add(name); }
        if (prefKeys != null) for (String k : prefKeys) if (k.startsWith("download.") && k.endsWith(".litertlm")) out.add(k.substring(9));
        return new ArrayList<>(out);
    }

    /** #2083: is this model one of the app's own list (src/devices/ai/llm-models.json, in the app)? list: file name → its address.
     *  Only then is it downloaded, and only from that address, whatever the page asks. */
    static boolean listed(java.util.Map<String, String> list, String name, String url) {
        return safeName(name) && url != null && url.startsWith("https://") && url.equals(list.get(name));
    }

    /** A model file name the app may write in its folder: a .litertlm, no folder in it. */
    static boolean safeName(String name) {
        return name != null && name.endsWith(".litertlm") && name.length() > 9 && name.indexOf('/') < 0 && name.indexOf('\\') < 0 && !name.startsWith(".");
    }
}
