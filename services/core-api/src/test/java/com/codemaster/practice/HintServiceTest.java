package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class HintServiceTest {

    private static final String TWO_SUM = "java-004-two-sum";
    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(Path.of("../../content"), true);

    private HintService with(long failures) {
        return new HintService(catalog, (user, question) -> failures);
    }

    @Test
    void noFailuresMeansNoHintsReleased() {
        var state = with(0).hintsFor("alice", TWO_SUM);

        assertThat(state.released()).isZero();
        assertThat(state.hints()).isEmpty();
        assertThat(state.totalHints()).isPositive();
    }

    @Test
    void hintsUnlockOneFailureAtATime() {
        int total = with(0).hintsFor("alice", TWO_SUM).totalHints();
        assertThat(total).isGreaterThanOrEqualTo(2);

        var afterOne = with(1).hintsFor("alice", TWO_SUM);
        assertThat(afterOne.released()).isEqualTo(1);
        assertThat(afterOne.hints()).containsExactly(catalog.hints(TWO_SUM).get(0));
    }

    @Test
    void neverReleasesMoreThanExist() {
        var state = with(999).hintsFor("alice", TWO_SUM);

        assertThat(state.released()).isEqualTo(state.totalHints());
        assertThat(state.hints()).hasSize(state.totalHints());
    }

    @Test
    void unknownQuestionIsNotFound() {
        assertThatThrownBy(() -> with(5).hintsFor("alice", "nope"))
                .isInstanceOf(AttemptService.QuestionNotFoundException.class);
    }
}
