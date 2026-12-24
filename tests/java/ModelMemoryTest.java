package io.github.wangchengyeh.yoga2;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

/** Issue 1604: what NativeLLM.kt remembers about its models (run by tests/native-llm-memory.test.js with javac). */
public final class ModelMemoryTest {
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    public static void main(String[] args) {
        String key = ModelMemory.failedKey("gemma.litertlm", "gpu", 135);
        check(key.equals("gemma.litertlm|gpu|135"), "a failure is kept with the app's version");
        Set<String> failed = ModelMemory.failedFor(Arrays.asList(key, "qwen.litertlm|cpu|134", "gemma.litertlm|npu|1135"), 135);
        check(failed.equals(Set.of("gemma.litertlm|gpu")), "only this version's failures count (an update forgets them; 1135 is not 135): " + failed);
        check(ModelMemory.failedFor(null, 135).isEmpty(), "nothing stored");

        String[] r = ModelMemory.remembered("gemma.litertlm|gpu|135", 135);
        check(r != null && r[0].equals("gemma.litertlm") && r[1].equals("gpu"), "the model that worked, in this version");
        check(ModelMemory.remembered("gemma.litertlm|gpu|134", 135) == null, "another version's choice is not kept");
        check(ModelMemory.remembered("system|system|135", 135)[0].equals("system"), "Gemini Nano is remembered too");
        check(ModelMemory.remembered("broken", 135) == null && ModelMemory.remembered(null, 135) == null, "nothing usable");

        List<String> here = ModelMemory.present(Arrays.asList("b.litertlm", "a.litertlm.part", "notes.txt"), Arrays.asList("download.c.litertlm", "download.a.litertlm", "failed", "trying"));
        check(here.equals(List.of("a.litertlm", "b.litertlm", "c.litertlm")), "here or coming down, each once, sorted (issue 213): " + here);

        java.util.Map<String, String> list = java.util.Map.of("gemma-4-E2B-it.litertlm", "https://a.example/gemma-4-E2B-it.litertlm", "../out.litertlm", "https://a.example/out", "plain.litertlm", "http://a.example/plain");
        check(ModelMemory.listed(list, "gemma-4-E2B-it.litertlm", "https://a.example/gemma-4-E2B-it.litertlm"), "#2083: on the list, from its own address");
        check(!ModelMemory.listed(list, "gemma-4-E2B-it.litertlm", "https://b.example/gemma-4-E2B-it.litertlm"), "#2083: another address");
        check(!ModelMemory.listed(list, "other.litertlm", "https://a.example/gemma-4-E2B-it.litertlm"), "#2083: another file");
        check(!ModelMemory.listed(list, "../out.litertlm", "https://a.example/out"), "#2083: a folder in the name, even on the list");
        check(!ModelMemory.listed(list, "plain.litertlm", "http://a.example/plain"), "#2083: not https");
        check(!ModelMemory.listed(list, "gemma-4-E2B-it.litertlm", null), "#2083: no address");
        check(ModelMemory.safeName("gemma-4-E2B-it.litertlm"), "a model file");
        for (String bad : new String[] { "../x.litertlm", "a/b.litertlm", "a\\b.litertlm", ".litertlm", "model.bin", null, ".hidden.litertlm" })
            check(!ModelMemory.safeName(bad), "not written: " + bad);
        // How the app ended in the middle of a load (ApplicationExitInfo's numbers, issue 1986).
        for (int asked : new int[] { 8, 10, 11, 15, 16 }) check(!ModelMemory.countsAgainstModel(asked), "someone ended the app, not the model: " + asked);
        for (int own : new int[] { 0, 1, 2, 3, 4, 5, 6, 7, 9, 12, 13, 14 }) check(ModelMemory.countsAgainstModel(own), "a crash, no memory, a signal, other: " + own);
        check(ModelMemory.countsAgainstModel(null), "an end the phone kept no record of");
        System.out.println("ok");
    }
}
