package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionController;
import java.nio.file.Path;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ReferenceSolutionApiTest {

    private static final Path CONTENT = Path.of("../../content");
    private static final String QUESTION = "java-004-two-sum";
    private static final String QUIZ = "aws-002-lambda-reserved-concurrency";
    private static final String WITHHELD = "java-035-parse-command";

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, false);

    private MockMvc mvc(Set<String> passed) {
        ReferenceSolutionService service = new ReferenceSolutionService(catalog,
                (user, question) -> passed.contains(user + "|" + question));
        return MockMvcBuilders.standaloneSetup(new QuestionController(catalog),
                new ReferenceSolutionController(service)).build();
    }

    @Test
    void the_solution_is_locked_with_a_stable_code_before_a_pass() throws Exception {
        mvc(Set.of()).perform(get("/api/v1/questions/" + QUESTION + "/reference-solution").principal(() -> "alice"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SOLUTION_LOCKED"));
    }

    @Test
    void the_solution_is_returned_as_language_and_code_after_a_pass() throws Exception {
        mvc(Set.of("alice|" + QUESTION)).perform(get("/api/v1/questions/" + QUESTION + "/reference-solution")
                        .principal(() -> "alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("java"))
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andExpect(jsonPath("$.tests").doesNotExist())
                .andExpect(jsonPath("$.hidden").doesNotExist());
    }

    @Test
    void a_quiz_has_no_reference_solution_even_after_a_pass() throws Exception {
        mvc(Set.of("alice|" + QUIZ)).perform(get("/api/v1/questions/" + QUIZ + "/reference-solution")
                        .principal(() -> "alice"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NO_REFERENCE_SOLUTION"));
    }

    @Test
    void a_withheld_reference_is_not_found_even_after_a_pass() throws Exception {
        mvc(Set.of("alice|" + WITHHELD)).perform(get("/api/v1/questions/" + WITHHELD + "/reference-solution")
                        .principal(() -> "alice"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NO_REFERENCE_SOLUTION"));
    }

    @Test
    void an_unknown_question_is_not_found() throws Exception {
        mvc(Set.of()).perform(get("/api/v1/questions/no-such/reference-solution").principal(() -> "alice"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("QUESTION_NOT_FOUND"));
    }

    @Test
    void the_question_detail_does_not_carry_the_solution() throws Exception {
        String detail = mvc(Set.of()).perform(get("/api/v1/questions/" + QUESTION)).andReturn().getResponse()
                .getContentAsString();

        assertThat(detail).doesNotContain("\"referenceSolution\"", "\"reference_solution\"", "\"code\"");
    }
}
