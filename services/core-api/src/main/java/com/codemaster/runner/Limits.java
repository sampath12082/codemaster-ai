package com.codemaster.runner;

import java.time.Duration;

/**
 * Resource limits applied to every runner container (design section 7).
 */
public record Limits(
        int memoryMb,
        double cpus,
        Duration wallTime,
        int maxProcesses,
        int maxOutputKb) {

    /** Limits for sample tests (design: 10 s wall time). */
    public static Limits sample() {
        return new Limits(512, 1.0, Duration.ofSeconds(10), 64, 64);
    }

    /** Limits for hidden tests (design: 15 s wall time). */
    public static Limits hidden() {
        return new Limits(512, 1.0, Duration.ofSeconds(15), 64, 64);
    }

    public Limits {
        if (memoryMb <= 0 || cpus <= 0 || maxProcesses <= 0 || maxOutputKb <= 0) {
            throw new IllegalArgumentException("limits must be positive");
        }
        if (wallTime == null || wallTime.isZero() || wallTime.isNegative()) {
            throw new IllegalArgumentException("wallTime must be positive");
        }
    }
}
