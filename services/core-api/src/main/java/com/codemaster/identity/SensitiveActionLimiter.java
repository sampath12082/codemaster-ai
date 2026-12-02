package com.codemaster.identity;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Limits how often one user can try a sensitive action (change password, delete the account, export). Every attempt
 * counts, successful or not, so a stolen session cannot be used to guess the password. Kept in memory: a restart
 * resets it, which is acceptable for a single-instance service.
 */
@Component
public class SensitiveActionLimiter {

    static final int MAX_ATTEMPTS = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);

    private final Clock clock;
    private final ConcurrentHashMap<String, Deque<Instant>> attempts = new ConcurrentHashMap<>();

    public SensitiveActionLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Records an attempt, or throws when the user has already made too many in the window. */
    public void check(long userId, String action) {
        Instant now = clock.instant();
        Deque<Instant> times = attempts.computeIfAbsent(userId + ":" + action, k -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && !times.peekFirst().isAfter(now.minus(WINDOW))) {
                times.pollFirst();
            }
            if (times.size() >= MAX_ATTEMPTS) {
                long wait = Math.max(1, Duration.between(now, times.peekFirst().plus(WINDOW)).toSeconds());
                throw new TooManyAttemptsException(wait);
            }
            times.addLast(now);
        }
    }

    public static class TooManyAttemptsException extends RuntimeException {
        private final long retryAfterSeconds;

        public TooManyAttemptsException(long retryAfterSeconds) {
            super("Too many attempts. Try again in a few minutes.");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long retryAfterSeconds() {
            return retryAfterSeconds;
        }
    }
}
