package com.codemaster.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The 28 Spring coding items load as MockMvc checks, and their expectations never reach the learner's view. */
class SpringGradingCatalogTest {

    private static final QuestionCatalog CATALOG = QuestionCatalog.fromDirectory(Path.of("../../content"), true);

    private static List<String> springIds() {
        // Only coding items run on MockMvc: quiz items are graded by answer key and written answers by the reviewer.
        return CATALOG.list().stream()
                .filter(q -> "SPRING_BOOT".equals(q.technology()) && "CODE".equals(q.answerMode()))
                .map(QuestionView::id).toList();
    }

    @Test
    void everySpringItemHasMockMvcChecksAndNoJavaTests() {
        List<String> ids = springIds();

        assertThat(ids).hasSize(28);
        for (String id : ids) {
            Grading grading = CATALOG.grading(id).orElseThrow();
            assertThat(grading.grader()).startsWith("spring-mockmvc");
            assertThat(grading.httpChecks()).as(id).isNotEmpty();
            assertThat(grading.tests()).as(id).isEmpty();
            assertThat(grading.entryMethod()).as(id).isNull();
            assertThat(grading.referenceSolution()).as(id).isNotBlank();
        }
    }

    @Test
    void eightItemsUseTheSecurityGrader() {
        long security = springIds().stream()
                .filter(id -> "spring-mockmvc-security".equals(CATALOG.grading(id).orElseThrow().grader()))
                .count();

        assertThat(security).isEqualTo(8);
    }

    @Test
    void checksKeepTheStatusBodyAuthAndHiddenFlagsFromTheContent() {
        Grading grading = CATALOG.grading("spring-009-role-based-access").orElseThrow();

        assertThat(grading.httpChecks()).hasSize(4);
        assertThat(grading.httpChecks().get(1).basicAuth()).isEqualTo("student:student-pass");
        assertThat(grading.httpChecks().get(1).expectStatus()).isEqualTo(403);
        assertThat(grading.httpChecks().get(3).hidden()).isTrue();
        assertThat(grading.httpChecks().get(2).expectJson()).containsEntry("status", "ok");
    }

    @Test
    void bodiesAreJsonText() {
        Grading grading = CATALOG.grading("spring-015-create-note").orElseThrow();

        assertThat(grading.httpChecks()).anySatisfy(check -> {
            assertThat(check.method()).isEqualTo("POST");
            assertThat(check.body()).isEqualTo("{\"title\":\"Study Spring\"}");
        });
    }
}
