package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class WeakAreaDetectorTest {

    private static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");
    private final WeakAreaDetector detector = new WeakAreaDetector();

    private static Attempt at(int daysAgo, boolean passed) {
        return new Attempt("q" + daysAgo, "spring", Difficulty.MEDIUM, passed,
                NOW.minusSeconds(daysAgo * 86_400L));
    }

    @Test
    void fewerThanTenAttemptsIsNotWeakOnPassRate() {
        List<Attempt> attempts = new ArrayList<>();
        for (int d = 9; d >= 0; d--) {
            attempts.add(at(d * 30, false)); // 10 failures, spread out so no consecutive rule fires
        }
        attempts.remove(0);
        assertThat(detector.isWeak(attempts, NOW)).isFalse();
    }

    @Test
    void lowPassRateOverLastTenAttemptsIsWeak() {
        List<Attempt> attempts = new ArrayList<>();
        for (int d = 100; d >= 10; d -= 10) {
            attempts.add(at(d, d % 20 == 0)); // spread out, so the consecutive rule cannot fire
        }
        attempts.add(at(5, false));
        attempts.add(at(4, true));
        attempts.add(at(3, false));
        attempts.add(at(2, false));
        attempts.add(at(1, false));
        // Last 10 attempts contain 3 passes, which is below 50%.
        assertThat(detector.isWeak(attempts, NOW)).isTrue();
    }

    @Test
    void threeConsecutiveRecentFailuresIsWeak() {
        List<Attempt> attempts = List.of(at(3, false), at(2, false), at(1, false));
        assertThat(detector.isWeak(attempts, NOW)).isTrue();
    }

    @Test
    void failuresOutsideFourteenDaysDoNotCount() {
        List<Attempt> attempts = List.of(at(30, false), at(20, false), at(16, false));
        assertThat(detector.isWeak(attempts, NOW)).isFalse();
    }

    @Test
    void aPassBreaksTheFailureRun() {
        List<Attempt> attempts = List.of(at(4, false), at(3, false), at(2, true), at(1, false));
        assertThat(detector.isWeak(attempts, NOW)).isFalse();
    }
}
