package io.github.wangchengyeh.yoga2;

public class HeatLevelTest {
    static void same(Object a, Object b) { if (a == null ? b != null : !a.equals(b)) throw new AssertionError(a + " is not " + b); }
    public static void main(String[] a) {
        String[] want = {"normal", "fair", "fair", "serious", "critical", "critical", "critical"};
        for (int k = 0; k < want.length; k++) same(HeatLevel.of(k), want[k]);
        same(HeatLevel.of(-1), null);
        HeatLevel h = new HeatLevel();
        same(h.changed(0), "normal"); same(h.changed(0), null);
        same(h.changed(1), "fair"); same(h.changed(2), null); same(h.changed(3), "serious");   // LIGHT to MODERATE: told once
        same(h.changed(-1), null); same(h.changed(4), "critical"); same(h.changed(1), "fair");
        System.out.println(HeatLevel.tell("serious"));
    }
}
