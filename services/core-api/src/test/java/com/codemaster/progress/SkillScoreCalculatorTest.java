package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class SkillScoreCalculatorTest {

    private static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");
    private final SkillScoreCalculator calculator = new SkillScoreCalculator();

    @Test
    void noAttemptsGivesNoScore() {
        assertThat(calculator.score(List.of(), NOW)).isEmpty();
    }

    @Test
    void attemptTodayThatPassedScoresOne() {
        var attempts = List.of(new Attempt("q1", "java", Difficulty.EASY, true, NOW));
        assertThat(calculator.score(attempts, NOW)).hasValueSatisfying(s -> assertThat(s).isCloseTo(1.0, within(1e-9)));
    }

    @Test
    void oldPassCountsHalfAsMuchAsRecentFailure() {
        // Pass 60 days ago has recency 0.5. Fail today has recency 1. Same weight, so 0.5 / 1.5.
        var attempts = List.of(
                new Attempt("q1", "java", Difficulty.EASY, true, NOW.minusSeconds(60L * 86_400)),
                new Attempt("q2", "java", Difficulty.EASY, false, NOW));
        assertThat(calculator.score(attempts, NOW)).hasValueSatisfying(s -> assertThat(s).isCloseTo(1.0 / 3.0, within(1e-9)));
    }

    @Test
    void harderQuestionsWeighMore() {
        var attempts = List.of(
                new Attempt("q1", "java", Difficulty.HARD, true, NOW),
                new Attempt("q2", "java", Difficulty.EASY, false, NOW));
        // 3 * 1 / (3 + 1) = 0.75
        assertThat(calculator.score(attempts, NOW)).hasValueSatisfying(s -> assertThat(s).isCloseTo(0.75, within(1e-9)));
    }

    @Test
    void aQuestionCountsOnceUsingItsBestResult() {
        var attempts = List.of(
                new Attempt("q1", "java", Difficulty.EASY, false, NOW.minusSeconds(86_400)),
                new Attempt("q1", "java", Difficulty.EASY, true, NOW));
        assertThat(calculator.score(attempts, NOW)).hasValueSatisfying(s -> assertThat(s).isCloseTo(1.0, within(1e-9)));
    }

    @Test
    void futureTimestampsAreTreatedAsToday() {
        var attempts = List.of(new Attempt("q1", "java", Difficulty.EASY, true, NOW.plusSeconds(3600)));
        assertThat(calculator.score(attempts, NOW)).hasValueSatisfying(s -> assertThat(s).isCloseTo(1.0, within(1e-9)));
    }

    private static org.assertj.core.data.Offset<Double> within(double value) {
        return org.assertj.core.data.Offset.offset(value);
    }
}
