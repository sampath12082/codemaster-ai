package com.codemaster.progress;

import java.time.Instant;
import java.util.Objects;

/**
 * One append-only learning action. Submission events need a question, skill and difficulty.
 * TIME_TICK needs a non-negative value (seconds). Other events may leave those fields empty.
 */
public record ProgressEvent(
        String userId,
        EventType type,
        String questionId,
        String skillId,
        Long technologyVersionId,
        Difficulty difficulty,
        Long value,
        Instant occurredAt) {

    public ProgressEvent {
        Objects.requireNonNull(userId, "userId");
        Objects.requireNonNull(type, "type");
        Objects.requireNonNull(occurredAt, "occurredAt");
        if (userId.isBlank()) {
            throw new IllegalArgumentException("userId must not be blank");
        }
        switch (type) {
            case SUBMISSION_PASSED, SUBMISSION_FAILED, ATTEMPT_STARTED -> {
                require(questionId, "questionId", type);
                require(skillId, "skillId", type);
                Objects.requireNonNull(difficulty, "difficulty is required for " + type);
            }
            case TIME_TICK -> {
                Objects.requireNonNull(value, "value (seconds) is required for TIME_TICK");
                if (value < 0) {
                    throw new IllegalArgumentException("TIME_TICK value must not be negative");
                }
            }
            case LESSON_COMPLETED -> require(skillId, "skillId", type);
        }
    }

    private static void require(String field, String name, EventType type) {
        if (field == null || field.isBlank()) {
            throw new IllegalArgumentException(name + " is required for " + type);
        }
    }
}
