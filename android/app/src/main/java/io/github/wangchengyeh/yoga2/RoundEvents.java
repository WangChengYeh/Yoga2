package io.github.wangchengyeh.yoga2;

import java.util.HashMap;
import java.util.Map;

/**
 * #1745: a listening round's start and audiostart go to the page once, as a browser sends them. The page's 12 s check
 * waits for them; a round asked for the microphone, held for a call and started again, or retried with the recognizer's
 * own microphone said them each time. Plain Java, tested alone (tests/java/RoundEventsTest.java).
 */
final class RoundEvents {
    private final Map<String, Integer> sent = new HashMap<>();

    /** True the first time this event is sent for round id (a new round starts afresh). */
    boolean first(String event, int id) {
        Integer last = sent.put(event, id);
        return last == null || last != id;
    }
}
