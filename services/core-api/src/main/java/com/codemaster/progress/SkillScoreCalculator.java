package com.codemaster.progress;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Skill score from design section 9A.3:
 *
 * <pre>
 * skill_score = sum(weight(d) * passed_i * recency(i)) / sum(weight(d) * recency(i))
 * recency(i)  = 0.5 ^ (days_since_attempt_i / 60)
 * </pre>
 *
 * Each question counts once. Its result is passed when any attempt passed, and its age is taken
 * from the most recent attempt. Returns a value between 0 and 1, or empty when there are no attempts.
 */
public final class SkillScoreCalculator {

    static final double HALF_LIFE_DAYS = 60.0;

    public Optional<Double> score(Collection<Attempt> attempts, Instant now) {
        Map<String, QuestionOutcome> perQuestion = new LinkedHashMap<>();
        for (Attempt attempt : attempts) {
            perQuestion.merge(attempt.questionId(),
                    new QuestionOutcome(attempt.difficulty(), attempt.passed(), attempt.occurredAt()),
                    QuestionOutcome::combine);
        }
        if (perQuestion.isEmpty()) {
            return Optional.empty();
        }

        double numerator = 0.0;
        double denominator = 0.0;
        for (QuestionOutcome outcome : perQuestion.values()) {
            double weightedRecency = outcome.difficulty().weight() * recency(outcome.latest(), now);
            denominator += weightedRecency;
            if (outcome.passed()) {
                numerator += weightedRecency;
            }
        }
        return Optional.of(numerator / denominator);
    }

    static double recency(Instant attemptedAt, Instant now) {
        double days = Duration.between(attemptedAt, now).toSeconds() / 86_400.0;
        if (days < 0) {
            days = 0;
        }
        return Math.pow(0.5, days / HALF_LIFE_DAYS);
    }

    private record QuestionOutcome(Difficulty difficulty, boolean passed, Instant latest) {

        QuestionOutcome combine(QuestionOutcome other) {
            Instant newest = latest.isAfter(other.latest()) ? latest : other.latest();
            return new QuestionOutcome(difficulty, passed || other.passed(), newest);
        }
    }
}
