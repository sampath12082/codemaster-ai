package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class ProgressSummarizerTest {

    private static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");
    private final ProgressSummarizer summarizer = new ProgressSummarizer();

    private static ProgressEvent submission(String skill, String question, boolean passed, Instant at) {
        return new ProgressEvent("u1",
                passed ? EventType.SUBMISSION_PASSED : EventType.SUBMISSION_FAILED,
                question, skill, null, Difficulty.EASY, null, at);
    }

    @Test
    void groupsSubmissionsBySkillAndIgnoresOtherEvents() {
        var events = List.of(
                submission("java", "q1", true, NOW),
                submission("spring", "q2", false, NOW),
                new ProgressEvent("u1", EventType.ATTEMPT_STARTED, "q3", "java", null, Difficulty.EASY, null, NOW),
                new ProgressEvent("u1", EventType.TIME_TICK, null, null, null, null, 30L, NOW));

        var summary = summarizer.summarize(events, NOW);

        assertThat(summary.keySet()).containsExactly("java", "spring");
        assertThat(summary.get("java").attempts()).isEqualTo(1);
        assertThat(summary.get("java").score()).hasValue(1.0);
        assertThat(summary.get("spring").score()).hasValue(0.0);
    }

    @Test
    void flagsSkillWithThreeRecentFailuresAsWeak() {
        var events = List.of(
                submission("spring", "q1", false, NOW.minusSeconds(3 * 86_400L)),
                submission("spring", "q2", false, NOW.minusSeconds(2 * 86_400L)),
                submission("spring", "q3", false, NOW.minusSeconds(86_400L)));

        assertThat(summarizer.summarize(events, NOW).get("spring").weak()).isTrue();
    }

    @Test
    void skillWithoutGradedSubmissionsIsNotSummarised() {
        var events = List.of(new ProgressEvent("u1", EventType.LESSON_COMPLETED,
                null, "java", null, null, null, NOW));

        assertThat(summarizer.summarize(events, NOW)).isEmpty();
    }
}
