package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.runner.TestCase;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class ReferenceSolutionServiceTest {

    /** Maven runs tests from services/core-api, so the shared content directory is two levels up. */
    private static final Path CONTENT = Path.of("../../content");
    private static final String JAVA = "java-004-two-sum";
    private static final String PYTHON = "python-001-count-words";
    private static final String SPRING = "spring-001-question-by-id";
    private static final String QUIZ = "aws-002-lambda-reserved-concurrency";
    private static final String WRITTEN = "aws-001-sqs-poison-messages";
    /** Reference solutions that quote a hidden test value literally, so they are withheld for everyone. */
    private static final Set<String> WITHHELD = Set.of(
            "java-035-parse-command", "java-114-pipeline-root-cause", "java-087-lexicographic-topological-order");

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, false);

    /** Passed = the learner has a SUBMISSION_PASSED event for the question. Failed-only is not in this set. */
    private ReferenceSolutionService service(Set<String> passed) {
        return new ReferenceSolutionService(catalog, (user, question) -> passed.contains(user + "|" + question));
    }

    @Test
    void the_solution_is_refused_before_the_learner_passes() {
        assertThatThrownBy(() -> service(Set.of()).solutionFor("alice", JAVA))
                .isInstanceOf(ReferenceSolutionService.NotPassedException.class);
    }

    @Test
    void the_solution_is_available_after_the_learner_passes_the_question() {
        ReferenceSolution solution = service(Set.of("alice|" + JAVA)).solutionFor("alice", JAVA);

        assertThat(solution.language()).isEqualTo("java");
        assertThat(solution.code()).contains("twoSum");
    }

    @Test
    void one_learner_passing_does_not_unlock_the_solution_for_another() {
        ReferenceSolutionService service = service(Set.of("alice|" + JAVA));

        assertThatThrownBy(() -> service.solutionFor("bob", JAVA))
                .isInstanceOf(ReferenceSolutionService.NotPassedException.class);
    }

    @Test
    void passing_one_question_does_not_unlock_another() {
        assertThatThrownBy(() -> service(Set.of("alice|" + JAVA)).solutionFor("alice", PYTHON))
                .isInstanceOf(ReferenceSolutionService.NotPassedException.class);
    }

    @Test
    void python_items_say_python_and_spring_items_say_java() {
        ReferenceSolutionService service = service(Set.of("alice|" + PYTHON, "alice|" + SPRING));

        assertThat(service.solutionFor("alice", PYTHON).language()).isEqualTo("python");
        assertThat(service.solutionFor("alice", SPRING).language()).isEqualTo("java");
    }

    @Test
    void quiz_items_have_no_reference_solution_even_after_a_pass() {
        assertThatThrownBy(() -> service(Set.of("alice|" + QUIZ)).solutionFor("alice", QUIZ))
                .isInstanceOf(ReferenceSolutionService.NoReferenceException.class);
    }

    @Test
    void written_items_have_no_reference_solution_even_after_a_pass() {
        assertThatThrownBy(() -> service(Set.of("alice|" + WRITTEN)).solutionFor("alice", WRITTEN))
                .isInstanceOf(ReferenceSolutionService.NoReferenceException.class);
    }

    @Test
    void an_unknown_question_is_reported_as_unknown() {
        assertThatThrownBy(() -> service(Set.of()).solutionFor("alice", "no-such-question"))
                .isInstanceOf(ReferenceSolutionService.UnknownQuestionException.class);
    }

    /**
     * The known items whose reference quotes a hidden value are withheld, even after a pass. New items may join the
     * withheld set when their reference quotes a hidden value too, so the set is checked to contain these, not to equal
     * them; {@code no_served_solution_contains_a_hidden_test_value} proves that nothing served quotes a hidden value.
     */
    @Test
    void references_quoting_a_hidden_value_are_withheld() {
        assertThat(service(Set.of()).withheldIds()).containsAll(WITHHELD);

        for (String id : service(Set.of()).withheldIds()) {
            assertThatThrownBy(() -> service(Set.of("alice|" + id)).solutionFor("alice", id))
                    .as(id)
                    .isInstanceOf(ReferenceSolutionService.NoReferenceException.class);
        }
    }

    /** Every served solution, read by a learner who passed everything, avoids the hidden values. */
    @Test
    void no_served_solution_contains_a_hidden_test_value() {
        ReferenceSolutionService everyone = new ReferenceSolutionService(catalog, (user, question) -> true);
        int checked = 0;
        for (var view : catalog.list()) {
            if (!"CODE".equals(view.answerMode())) {
                continue;
            }
            String code;
            try {
                code = everyone.solutionFor("grader", view.id()).code();
            } catch (ReferenceSolutionService.NoReferenceException e) {
                continue; // SQL items and withheld references
            }
            checked++;
            for (TestCase test : catalog.grading(view.id()).map(g -> g.tests()).orElse(List.of())) {
                if (!test.hidden()) {
                    continue;
                }
                for (String value : List.of(test.input(), test.expectedOutput())) {
                    if (value != null && value.strip().length() >= 3 && !Set.of("true", "false", "null").contains(value.strip())
                            && !view.statement().contains(value.strip())) {
                        String body = code.lines()
                                .filter(line -> !line.strip().startsWith("package ") && !line.strip().startsWith("import "))
                                .collect(Collectors.joining("\n"));
                        Pattern token = Pattern.compile("(?<![A-Za-z0-9_])" + Pattern.quote(value.strip()) + "(?![A-Za-z0-9_])");
                        assertThat(token.matcher(body).find()).as("%s serves hidden value %s", view.id(), value).isFalse();
                    }
                }
            }
        }
        assertThat(checked).isPositive();
    }
}
