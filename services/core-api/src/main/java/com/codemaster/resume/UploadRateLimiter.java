package com.codemaster.resume;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * A sliding-window limit on resume uploads per caller (a learner id, or a portal candidate). Every attempt that
 * reaches the endpoint counts, accepted or not, so a script cannot use rejected files to hammer the scanner.
 * State is in memory and resets when the API restarts.
 */
public class UploadRateLimiter {

    /** Thrown when the caller has used up the window. {@code retryAfterSeconds} is for the Retry-After header. */
    public static class LimitExceededException extends RuntimeException {
        private final long retryAfterSeconds;

        public LimitExceededException(long retryAfterSeconds) {
            super("Too many resume uploads. Try again in " + Math.max(1, (retryAfterSeconds + 59) / 60) + " minute(s).");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long retryAfterSeconds() {
            return retryAfterSeconds;
        }
    }

    private final int max;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Instant>> attempts = new ConcurrentHashMap<>();

    public UploadRateLimiter(int max, Duration window, Clock clock) {
        this.max = max;
        this.window = window;
        this.clock = clock;
    }

    /** Records one attempt, or throws when the caller already made {@code max} attempts inside the window. */
    public void acquire(String caller) {
        Instant now = clock.instant();
        Instant cutoff = now.minus(window);
        // Idle callers are dropped so the map cannot grow without bound.
        attempts.values().removeIf(q -> {
            synchronized (q) {
                return q.isEmpty() || q.peekLast().isBefore(cutoff);
            }
        });
        Deque<Instant> queue = attempts.computeIfAbsent(caller, k -> new ArrayDeque<>());
        synchronized (queue) {
            while (!queue.isEmpty() && !queue.peekFirst().isAfter(cutoff)) {
                queue.pollFirst();
            }
            if (queue.size() >= max) {
                long wait = Duration.between(now, queue.peekFirst().plus(window)).toSeconds() + 1;
                throw new LimitExceededException(wait);
            }
            queue.addLast(now);
        }
    }
}
