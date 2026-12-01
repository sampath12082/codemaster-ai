package com.codemaster.catalog;

/**
 * Time limit per question, in whole minutes. The YAML field {@code time_limit_minutes} overrides the default.
 * Defaults depend on technology and difficulty; manual-review (written answer) questions use one fixed value.
 * Keep this table in step with the "Time limits" section of docs/HANDOVER.md.
 */
public final class TimeLimits {

    public static final int MAX_MINUTES = 180;
    public static final int WRITTEN_ANSWER_MINUTES = 15;

    private TimeLimits() {
    }

    /** The default for a question with no override. Unknown difficulties are rejected by the caller. */
    public static int defaultMinutes(String technology, String difficulty, boolean writtenAnswer) {
        if (writtenAnswer) {
            return WRITTEN_ANSWER_MINUTES;
        }
        boolean springBoot = "SPRING_BOOT".equals(technology);
        return switch (difficulty) {
            case "EASY" -> springBoot ? 15 : 10;
            case "MEDIUM" -> springBoot ? 30 : 20;
            case "HARD" -> springBoot ? 45 : 35;
            default -> throw new IllegalArgumentException("unknown difficulty " + difficulty);
        };
    }

    /**
     * Reads the raw YAML value. Returns null when the field is absent. Only a whole number from 1 to 180 is accepted;
     * a string, a fraction or a boolean is rejected.
     */
    public static Integer parseOverride(Object raw) {
        if (raw == null) {
            return null;
        }
        if (!(raw instanceof Integer minutes) || minutes < 1 || minutes > MAX_MINUTES) {
            throw new IllegalArgumentException(
                    "time_limit_minutes must be a whole number from 1 to " + MAX_MINUTES + ", got " + raw);
        }
        return minutes;
    }

    /** The effective limit: the override when present, otherwise the default. */
    public static int effective(Integer override, String technology, String difficulty, boolean writtenAnswer) {
        return override != null ? override : defaultMinutes(technology, difficulty, writtenAnswer);
    }
}
