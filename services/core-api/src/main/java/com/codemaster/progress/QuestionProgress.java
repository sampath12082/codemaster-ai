package com.codemaster.progress;

import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * One learner's history on one question. A question stays solved once any submission has passed, so a
 * later failed reattempt does not take the completion away.
 *
 * @param attempts      submissions that were graded, passed or not
 * @param lastPassed    the outcome of the latest submission
 * @param firstSolvedAt null until a submission passes
 */
public record QuestionProgress(
        boolean solved,
        int attempts,
        boolean lastPassed,
        Instant firstSolvedAt,
        Instant lastAttemptAt) {

    /** By question id. Only submissions count: opening a question or starting it does not. */
    public static Map<String, QuestionProgress> from(Collection<ProgressEvent> events) {
        List<ProgressEvent> submissions = events.stream()
                .filter(e -> e.type() == EventType.SUBMISSION_PASSED || e.type() == EventType.SUBMISSION_FAILED)
                .sorted(Comparator.comparing(ProgressEvent::occurredAt))
                .toList();
        Map<String, QuestionProgress> byQuestion = new LinkedHashMap<>();
        for (ProgressEvent event : submissions) {
            boolean passed = event.type() == EventType.SUBMISSION_PASSED;
            byQuestion.merge(event.questionId(),
                    new QuestionProgress(passed, 1, passed, passed ? event.occurredAt() : null, event.occurredAt()),
                    (before, now) -> new QuestionProgress(
                            before.solved() || now.solved(),
                            before.attempts() + 1,
                            now.lastPassed(),
                            before.firstSolvedAt() != null ? before.firstSolvedAt() : now.firstSolvedAt(),
                            now.lastAttemptAt()));
        }
        return byQuestion;
    }
}
