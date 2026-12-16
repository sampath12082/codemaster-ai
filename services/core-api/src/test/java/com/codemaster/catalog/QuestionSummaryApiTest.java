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
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class QuestionSummaryApiTest {

    private static final Path CONTENT = Path.of("../../content");
    private static final Set<String> SUMMARY_FIELDS = Set.of(
            "id", "technology", "type", "difficulty", "title", "skills", "answerMode", "timeLimitMinutes");
    private static final QuestionCatalog CATALOG = QuestionCatalog.fromDirectory(CONTENT, false);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new QuestionController(CATALOG)).build();

    @Test
    void summariesCarryOnlyTheFieldsTheListNeeds() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/questions/summaries"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-cache"))
                .andReturn();
        JsonNode table = new ObjectMapper().readTree(result.getResponse().getContentAsByteArray());

        JsonNode fields = table.get("fields");
        assertThat(fields.isArray()).isTrue();
        for (JsonNode field : fields) {
            assertThat(SUMMARY_FIELDS).contains(field.asText());
        }
        assertThat(table.get("rows")).hasSize(CATALOG.list().size()).isNotEmpty();
        for (JsonNode row : table.get("rows")) {
            assertThat(row).hasSize(fields.size());
        }
        // Nothing learner-detail or grading-related can be in the body: it is the field names, all checked above, and
        // rows of plain values (skills being a list of words). Values are not searched for field names, because a
        // skill may well be called "examples" or "objectives".
        assertThat(table.size()).isEqualTo(2);
        for (JsonNode row : table.get("rows")) {
            for (JsonNode value : row) {
                assertThat(value.isObject()).isFalse();
                value.forEach(element -> assertThat(element.isValueNode()).isTrue());
            }
        }
    }

    @Test
    void summariesKeepTheFieldsThatCardsFiltersAndTheInterviewUse() throws Exception {
        mvc.perform(get("/api/v1/questions/summaries"))
                .andExpect(jsonPath("$.fields.length()").value(SUMMARY_FIELDS.size()))
                .andExpect(jsonPath("$.rows[0].length()").value(SUMMARY_FIELDS.size()))
                .andExpect(jsonPath("$.rows[0][0]").isNotEmpty());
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
        int questions = CATALOG.list().size();
        // About 150 bytes per question today (id, title, tags and a few short fields): a statement or quiz option
        // creeping in would multiply that, so the budget is per question and grows with the content.
        assertThat(bytes).isLessThan(200 * questions + 2048);
    }

    @Test
    void detailEndpointStillReturnsTheFullQuestion() throws Exception {
        mvc.perform(get("/api/v1/questions/java-004-two-sum"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statement").isNotEmpty())
                .andExpect(jsonPath("$.examples").isArray());
    }
}
