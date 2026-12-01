package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class QuestionProgressTest {

    private static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

    private static ProgressEvent event(EventType type, String question, int minute) {
        return new ProgressEvent("u1", type, question, "skill", null, Difficulty.EASY, null,
                START.plusSeconds(minute * 60L));
    }

    @Test
    void a_failed_reattempt_does_not_remove_completion() {
        var progress = QuestionProgress.from(List.of(
                event(EventType.SUBMISSION_FAILED, "q1", 1),
                event(EventType.SUBMISSION_PASSED, "q1", 2),
                event(EventType.SUBMISSION_PASSED, "q1", 3),
                event(EventType.SUBMISSION_FAILED, "q1", 4))).get("q1");

        assertThat(progress.solved()).isTrue();
        assertThat(progress.attempts()).isEqualTo(4);
        assertThat(progress.lastPassed()).isFalse();
        assertThat(progress.firstSolvedAt()).isEqualTo(START.plusSeconds(120));
        assertThat(progress.lastAttemptAt()).isEqualTo(START.plusSeconds(240));
    }

    @Test
    void events_are_read_in_time_order() {
        var progress = QuestionProgress.from(List.of(
                event(EventType.SUBMISSION_PASSED, "q1", 5),
                event(EventType.SUBMISSION_FAILED, "q1", 1))).get("q1");

        assertThat(progress.lastPassed()).isTrue();
        assertThat(progress.lastAttemptAt()).isEqualTo(START.plusSeconds(300));
    }

    @Test
    void starting_a_question_is_not_an_attempt() {
        assertThat(QuestionProgress.from(List.of(event(EventType.ATTEMPT_STARTED, "q1", 1)))).isEmpty();
    }

    @Test
    void an_unsolved_question_has_no_solved_time() {
        var progress = QuestionProgress.from(List.of(event(EventType.SUBMISSION_FAILED, "q2", 1))).get("q2");

        assertThat(progress.solved()).isFalse();
        assertThat(progress.firstSolvedAt()).isNull();
    }
}
