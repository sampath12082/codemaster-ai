package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionController;
import com.codemaster.runner.TestCase;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AssessmentApiTest {

    private static final Path CONTENT = Path.of("../../content");
    private static final String QUESTION = "java-004-two-sum";

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, false);

    private MockMvc mvc(Set<String> submitted) {
        AssessmentService service = new AssessmentService(catalog,
                (user, question) -> submitted.contains(user + "|" + question));
        return MockMvcBuilders.standaloneSetup(new QuestionController(catalog), new AssessmentController(service))
                .build();
    }

    @Test
    void notes_are_refused_with_a_stable_code_before_submission() throws Exception {
        mvc(Set.of()).perform(get("/api/v1/questions/" + QUESTION + "/assessment").principal(() -> "alice"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ASSESSMENT_LOCKED"));
    }

    @Test
    void notes_are_returned_after_the_learner_submits_the_question() throws Exception {
        mvc(Set.of("alice|" + QUESTION)).perform(get("/api/v1/questions/" + QUESTION + "/assessment")
                        .principal(() -> "alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.probes").isNotEmpty())
                .andExpect(jsonPath("$.timeComplexity").isNotEmpty())
                .andExpect(jsonPath("$.spaceComplexity").isNotEmpty())
                .andExpect(jsonPath("$.edgeCases").isArray())
                .andExpect(jsonPath("$.followUps").isArray());
    }

    @Test
    void an_unknown_question_is_not_found() throws Exception {
        mvc(Set.of()).perform(get("/api/v1/questions/no-such/assessment").principal(() -> "alice"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("QUESTION_NOT_FOUND"));
    }

    @Test
    void the_question_list_and_detail_never_carry_notes() throws Exception {
        MockMvc mvc = mvc(Set.of());
        String list = mvc.perform(get("/api/v1/questions")).andReturn().getResponse().getContentAsString();
        String detail = mvc.perform(get("/api/v1/questions/" + QUESTION)).andReturn().getResponse()
                .getContentAsString();

        for (String body : List.of(list, detail)) {
            assertThat(body).doesNotContain("\"assessment\"", "\"timeComplexity\"", "\"spaceComplexity\"", "\"edgeCases\"",
                    "\"followUps\"", "\"probes\"");
        }
        for (var view : catalog.list()) {
            String single = mvc.perform(get("/api/v1/questions/" + view.id())).andReturn().getResponse()
                    .getContentAsString();
            assertThat(single).doesNotContain("\"timeComplexity\"", "\"edgeCases\"", "\"followUps\"", "\"probes\"");
        }
    }

    @Test
    void no_served_note_quotes_a_hidden_test_argument_or_expected_value() {
        AssessmentService service = new AssessmentService(catalog, (user, question) -> true);
        for (var view : catalog.list()) {
            if (catalog.assessment(view.id()).isEmpty()) {
                continue;
            }
            AssessmentNotes notes = service.notesFor("grader", view.id());
            String served = String.join(" ", notes.probes(), notes.timeComplexity(), notes.spaceComplexity(),
                    String.join(" ", notes.concepts()), String.join(" ", notes.edgeCases()),
                    String.join(" ", notes.followUps()));
            for (TestCase test : catalog.grading(view.id()).map(g -> g.tests()).orElse(List.of())) {
                if (!test.hidden()) {
                    continue;
                }
                for (String value : List.of(test.input(), test.expectedOutput())) {
                    if (value != null && value.strip().length() >= 3) {
                        assertThat(served).as("%s quotes hidden value %s", view.id(), value)
                                .doesNotContain(value.strip());
                    }
                }
            }
        }
    }
}
