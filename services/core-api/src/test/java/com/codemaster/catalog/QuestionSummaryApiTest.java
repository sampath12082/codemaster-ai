package com.codemaster.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Path;
import java.util.Iterator;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class QuestionSummaryApiTest {

    private static final Path CONTENT = Path.of("../../content");
    private static final Set<String> SUMMARY_FIELDS = Set.of(
            "id", "technology", "versions", "type", "difficulty", "title", "skills", "status", "answerMode",
            "timeLimitMinutes");
    private static final QuestionCatalog CATALOG = QuestionCatalog.fromDirectory(CONTENT, false);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new QuestionController(CATALOG)).build();

    @Test
    void summariesCarryOnlyTheFieldsTheListNeeds() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/questions/summaries"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-cache"))
                .andReturn();
        JsonNode items = new ObjectMapper().readTree(result.getResponse().getContentAsByteArray());

        assertThat(items.isArray()).isTrue();
        assertThat(items).hasSize(CATALOG.list().size()).isNotEmpty();
        for (JsonNode item : items) {
            Iterator<String> names = item.fieldNames();
            while (names.hasNext()) {
                assertThat(SUMMARY_FIELDS).contains(names.next());
            }
        }
        // Nothing learner-detail or grading-related, in any item.
        String body = result.getResponse().getContentAsString();
        for (String detail : new String[] {"statement", "examples", "objectives", "constraints", "referenceLinks",
                "signature", "quiz", "options", "tests", "hints", "referenceSolution", "expected", "answer"}) {
            assertThat(body).doesNotContain("\"" + detail + "\"");
        }
    }

    @Test
    void summariesKeepTheFieldsThatCardsFiltersAndTheInterviewUse() throws Exception {
        mvc.perform(get("/api/v1/questions/summaries"))
                .andExpect(jsonPath("$[0].id").isNotEmpty())
                .andExpect(jsonPath("$[0].technology").isNotEmpty())
                .andExpect(jsonPath("$[0].title").isNotEmpty())
                .andExpect(jsonPath("$[0].answerMode").isNotEmpty())
                .andExpect(jsonPath("$[0].timeLimitMinutes").isNumber());
    }

    @Test
    void summariesCarryAnETagAndAnswerNotModifiedForTheSameContent() throws Exception {
        String etag = mvc.perform(get("/api/v1/questions/summaries"))
                .andExpect(header().string("ETag", org.hamcrest.Matchers.startsWith("W/\"")))
                .andReturn().getResponse().getHeader("ETag");

        mvc.perform(get("/api/v1/questions/summaries").header("If-None-Match", etag))
                .andExpect(status().isNotModified())
                .andExpect(content().bytes(new byte[0]));
        mvc.perform(get("/api/v1/questions/summaries").header("If-None-Match", "\"other\", " + etag))
                .andExpect(status().isNotModified());
        mvc.perform(get("/api/v1/questions/summaries").header("If-None-Match", "*"))
                .andExpect(status().isNotModified());
        mvc.perform(get("/api/v1/questions/summaries").header("If-None-Match", "W/\"stale\""))
                .andExpect(status().isOk());
    }

    @Test
    void summariesStayUnderTheFirstScreenBudget() throws Exception {
        int bytes = mvc.perform(get("/api/v1/questions/summaries")).andReturn().getResponse().getContentAsByteArray().length;
        assertThat(bytes).isLessThan(60 * 1024);
    }

    @Test
    void detailEndpointStillReturnsTheFullQuestion() throws Exception {
        mvc.perform(get("/api/v1/questions/java-004-two-sum"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statement").isNotEmpty())
                .andExpect(jsonPath("$.examples").isArray());
    }
}
