package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import java.nio.file.Path;
import java.util.Set;
import org.junit.jupiter.api.Test;

class AssessmentServiceTest {

    /** Maven runs tests from services/core-api, so the shared content directory is two levels up. */
    private static final Path CONTENT = Path.of("../../content");
    private static final String WITH_NOTES = "java-004-two-sum";

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, false);

    private AssessmentService service(Set<String> submitted) {
        return new AssessmentService(catalog, (user, question) -> submitted.contains(user + "|" + question));
    }

    @Test
    void notes_are_refused_before_the_learner_submits_the_question() {
        AssessmentService service = service(Set.of());

        assertThatThrownBy(() -> service.notesFor("alice", WITH_NOTES))
                .isInstanceOf(AssessmentService.NotSubmittedException.class);
    }

    @Test
    void one_learner_submitting_does_not_unlock_notes_for_another() {
        AssessmentService service = service(Set.of("alice|" + WITH_NOTES));

        assertThat(service.notesFor("alice", WITH_NOTES).probes()).isNotBlank();
        assertThatThrownBy(() -> service.notesFor("bob", WITH_NOTES))
                .isInstanceOf(AssessmentService.NotSubmittedException.class);
    }

    @Test
    void a_submitted_question_without_notes_says_so() {
        String withoutNotes = catalog.list().stream()
                .map(v -> v.id())
                .filter(id -> catalog.assessment(id).isEmpty())
                .findFirst()
                .orElseThrow();
        AssessmentService service = service(Set.of("alice|" + withoutNotes));

        assertThatThrownBy(() -> service.notesFor("alice", withoutNotes))
                .isInstanceOf(AssessmentService.NoNotesException.class);
    }

    @Test
    void an_unknown_question_is_reported_as_unknown_even_before_any_submission() {
        assertThatThrownBy(() -> service(Set.of()).notesFor("alice", "no-such-question"))
                .isInstanceOf(AssessmentService.UnknownQuestionException.class);
    }
}
