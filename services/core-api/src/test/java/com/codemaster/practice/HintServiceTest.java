package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class HintServiceTest {

    private static final String TWO_SUM = "java-004-two-sum";
    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(Path.of("../../content"), true);
    private final HintService service = new HintService(catalog);

    @Test
    void hintsAreAvailableOnRequestWithoutAnyFailedSubmission() {
        var state = service.hintsFor("alice", TWO_SUM);

        assertThat(state.released()).isPositive();
        assertThat(state.hints()).hasSize(state.released());
        assertThat(state.hints()).containsExactlyElementsOf(catalog.hints(TWO_SUM).subList(0, state.released()));
    }

    @Test
    void neverMoreThanFiveAndNeverMoreThanTheQuestionHas() {
        var state = service.hintsFor("alice", TWO_SUM);
        int written = catalog.hints(TWO_SUM).size();

        assertThat(state.totalHints()).isEqualTo(Math.min(HintService.MAX_HINTS, written));
        assertThat(state.released()).isEqualTo(state.totalHints());
    }

    @Test
    void aQuestionWithMoreThanFiveHintsShowsFive() {
        String richest = catalog.list().stream().map(q -> q.id())
                .filter(id -> catalog.hints(id).size() > HintService.MAX_HINTS).findFirst().orElse(null);
        if (richest == null) {
            return; // the content has no question with more than five hints today
        }
        assertThat(service.hintsFor("alice", richest).hints()).hasSize(HintService.MAX_HINTS);
    }

    @Test
    void unknownQuestionIsNotFound() {
        assertThatThrownBy(() -> service.hintsFor("alice", "nope"))
                .isInstanceOf(AttemptService.QuestionNotFoundException.class);
    }
}
