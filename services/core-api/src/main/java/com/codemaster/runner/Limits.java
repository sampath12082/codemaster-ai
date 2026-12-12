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

    /**
     * Limits for Spring MockMvc runs. Memory is unchanged: all 19 reference solutions pass in 512 MB with the
     * heap capped at 256 MB. Wall time is 30 s, not 15 s: javac plus Spring startup took 6 to 11 s per item
     * on the grading host, and the margin keeps a busy host from failing correct answers. Output is 512 KB,
     * not 64 KB, so that a learner's JSON bodies are not cut off.
     */
    public static Limits spring() {
        return new Limits(512, 1.0, Duration.ofSeconds(30), 64, 512);
    }

    /** Limits for hidden tests (design: 15 s wall time). */
    public static Limits hidden() {
        return new Limits(512, 1.0, Duration.ofSeconds(15), 64, 64);
    }

    /** Limits for SQL runs. The container starts its own SQL Server, which needs about 2 GB of memory. */
    public static Limits sql() {
        return new Limits(2048, 2.0, Duration.ofSeconds(60), 512, 64);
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
