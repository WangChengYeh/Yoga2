package io.github.wangchengyeh.yoga2;

/** #2262: how hot the phone says it is, in the four levels every app reports (iPhone's ProcessInfo.thermalState names):
 *  normal, fair, serious, critical. Plain Java, run by tests/java/HeatLevelTest.java. */
final class HeatLevel {
    // PowerManager.THERMAL_STATUS_*; the numbers are checked against the SDK (tests/android-heat.test.js).
    static final int NONE = 0, LIGHT = 1, MODERATE = 2, SEVERE = 3, CRITICAL = 4;
    private String last;

    /** Android's status as a level; null for a number that is none of its own. MODERATE is fair: Android says of it that the use is not
     *  largely impacted, and a OnePlus is there after a while of ordinary use (41 °C); at serious the 3D goes down to half at once. */
    static String of(int status) {
        if (status < NONE) return null;
        if (status == NONE) return "normal";
        if (status <= MODERATE) return "fair";
        return status == SEVERE ? "serious" : "critical";
    }

    /** The level to tell the page, or null when it is the one it was told last (LIGHT to MODERATE is no change). */
    synchronized String changed(int status) {
        String level = of(status);
        if (level == null || level.equals(last)) return null;
        return last = level;
    }

    /** What is run in the page: the level first, then the event (the page's code may start listening later, and reads it). */
    static String tell(String level) {
        return "window.__yoga2Heat='" + level + "';window.dispatchEvent(new CustomEvent('app-heat',{detail:{level:'" + level + "'}}))";
    }
}
