package com.codemaster.progress;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;

/**
 * Weak-area rules from design section 9A.4. A skill is weak when either rule holds:
 *
 * <ul>
 *   <li>the pass rate over the last 10 attempts is below 50%, or</li>
 *   <li>there are 3 or more consecutive failures within the last 14 days.</li>
 * </ul>
 *
 * The first rule needs 10 attempts. Fewer attempts never make a skill weak on this rule alone.
 */
public final class WeakAreaDetector {

    static final int WINDOW = 10;
    static final double MIN_PASS_RATE = 0.5;
    static final int CONSECUTIVE_FAILURES = 3;
    static final Duration FAILURE_WINDOW = Duration.ofDays(14);

    public boolean isWeak(Collection<Attempt> skillAttempts, Instant now) {
        List<Attempt> ordered = skillAttempts.stream()
                .sorted(Comparator.comparing(Attempt::occurredAt))
                .toList();
        return lowPassRate(ordered) || consecutiveFailures(ordered, now);
    }

    private boolean lowPassRate(List<Attempt> ordered) {
        if (ordered.size() < WINDOW) {
            return false;
        }
        List<Attempt> last = ordered.subList(ordered.size() - WINDOW, ordered.size());
        long passes = last.stream().filter(Attempt::passed).count();
        return (double) passes / WINDOW < MIN_PASS_RATE;
    }

    private boolean consecutiveFailures(List<Attempt> ordered, Instant now) {
        Instant windowStart = now.minus(FAILURE_WINDOW);
        int run = 0;
        for (Attempt attempt : ordered) {
            if (attempt.occurredAt().isBefore(windowStart)) {
                continue;
            }
            run = attempt.passed() ? 0 : run + 1;
            if (run >= CONSECUTIVE_FAILURES) {
                return true;
            }
        }
        return false;
    }
}
