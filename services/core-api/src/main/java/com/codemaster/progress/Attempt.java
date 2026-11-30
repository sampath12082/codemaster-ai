package com.codemaster.progress;

import java.time.Instant;
import java.util.Objects;

/**
 * One graded attempt at a question. Built from ProgressEvents, never edited.
 *
 * @param questionId  the question that was attempted
 * @param skillId     the skill the question tests
 * @param difficulty  difficulty of the question
 * @param passed      true when the submission passed every hidden test
 * @param occurredAt  when the attempt finished, in UTC
 */
public record Attempt(
        String questionId,
        String skillId,
        Difficulty difficulty,
        boolean passed,
        Instant occurredAt) {

    public Attempt {
        Objects.requireNonNull(questionId, "questionId");
        Objects.requireNonNull(skillId, "skillId");
        Objects.requireNonNull(difficulty, "difficulty");
        Objects.requireNonNull(occurredAt, "occurredAt");
    }
}
