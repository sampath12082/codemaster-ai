package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class ProgressEventTest {

    private static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");

    @Test
    void submissionPassedWithQuestionSkillAndDifficultyIsAccepted() {
        assertThatCode(() -> new ProgressEvent("u1", EventType.SUBMISSION_PASSED,
                "java-002-palindrome", "java", null, Difficulty.EASY, null, NOW))
                .doesNotThrowAnyException();
    }

    @Test
    void submissionWithoutDifficultyIsRejected() {
        assertThatThrownBy(() -> new ProgressEvent("u1", EventType.SUBMISSION_FAILED,
                "java-002-palindrome", "java", null, null, null, NOW))
                .isInstanceOf(NullPointerException.class)
                .hasMessageContaining("difficulty");
    }

    @Test
    void submissionWithBlankQuestionIsRejected() {
        assertThatThrownBy(() -> new ProgressEvent("u1", EventType.SUBMISSION_PASSED,
                " ", "java", null, Difficulty.EASY, null, NOW))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("questionId");
    }

    @Test
    void timeTickNeedsNonNegativeValue() {
        assertThatCode(() -> new ProgressEvent("u1", EventType.TIME_TICK,
                null, null, null, null, 30L, NOW)).doesNotThrowAnyException();
        assertThatThrownBy(() -> new ProgressEvent("u1", EventType.TIME_TICK,
                null, null, null, null, -1L, NOW))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ProgressEvent("u1", EventType.TIME_TICK,
                null, null, null, null, null, NOW))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void lessonCompletedNeedsSkill() {
        assertThatThrownBy(() -> new ProgressEvent("u1", EventType.LESSON_COMPLETED,
                null, null, null, null, null, NOW))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("skillId");
    }

    @Test
    void blankUserIsRejected() {
        assertThatThrownBy(() -> new ProgressEvent(" ", EventType.TIME_TICK,
                null, null, null, null, 5L, NOW))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
