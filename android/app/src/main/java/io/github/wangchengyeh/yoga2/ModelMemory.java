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
 *  - A file the person picks on the phone is saved under its own name only: no folder in it. */
final class ModelMemory {
    private ModelMemory() {}

    static String failedKey(String file, String backend, long version) { return file + "|" + backend + "|" + version; }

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

    /** A model file name the app may write in its folder: a .litertlm, no folder in it. */
    static boolean safeName(String name) {
        return name != null && name.endsWith(".litertlm") && name.length() > 9 && name.indexOf('/') < 0 && name.indexOf('\\') < 0 && !name.startsWith(".");
    }
}
