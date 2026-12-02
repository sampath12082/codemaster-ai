package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class SensitiveActionLimiterTest {

    /** A clock the test moves by hand. */
    static class Hand extends Clock {
        Instant now = Instant.parse("2026-01-01T00:00:00Z");

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final Hand clock = new Hand();
    private final SensitiveActionLimiter limiter = new SensitiveActionLimiter(clock);

    @Test
    void refusesTheAttemptAfterTheLimitAndReportsHowLongToWait() {
        for (int i = 0; i < SensitiveActionLimiter.MAX_ATTEMPTS; i++) {
            limiter.check(1, "export");
        }
        clock.now = clock.now.plusSeconds(60);
        assertThatThrownBy(() -> limiter.check(1, "export"))
                .isInstanceOfSatisfying(SensitiveActionLimiter.TooManyAttemptsException.class,
                        e -> assertThat(e.retryAfterSeconds()).isEqualTo(Duration.ofMinutes(14).toSeconds()));
    }

    @Test
    void usersAndActionsAreCountedSeparately() {
        for (int i = 0; i < SensitiveActionLimiter.MAX_ATTEMPTS; i++) {
            limiter.check(1, "export");
        }
        limiter.check(2, "export");
        limiter.check(1, "delete-account");
    }

    @Test
    void theWindowSlidesOn() {
        for (int i = 0; i < SensitiveActionLimiter.MAX_ATTEMPTS; i++) {
            limiter.check(1, "export");
        }
        clock.now = clock.now.plus(SensitiveActionLimiter.WINDOW).plusSeconds(1);
        limiter.check(1, "export");
    }
}
