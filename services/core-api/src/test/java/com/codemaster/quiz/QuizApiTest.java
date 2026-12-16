package com.codemaster.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionController;
import com.codemaster.practice.AttemptService;
import com.codemaster.practice.PracticeController;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * API-level checks for quiz questions. The learner may not see the answer or the explanation before submitting,
 * and a submission is graded, recorded and rejected exactly as the rules say.
 */
class QuizApiTest {

    private static final Path CONTENT = Path.of("../../content");
    private static final String MCQ = "java-101-sealed-permits";

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, false);
    private final List<ProgressEvent> recorded = new ArrayList<>();
    private final ObjectMapper json = new ObjectMapper();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        QuizService quizzes = new QuizService(catalog, recorded::add,
                Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC));
        // The real AttemptService: its runner must never run for a quiz. Code paths fail before the runner is called.
        AttemptService attempts = new AttemptService(catalog, spec -> {
            throw new AssertionError("the code runner must not be used for quiz tests");
        }, recorded::add, Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC));
        mvc = MockMvcBuilders.standaloneSetup(
                new QuestionController(catalog),
                new PracticeController(attempts, quizzes)).build();
    }

    private List<String> quizIds() {
        return catalog.list().stream().map(v -> v.id()).filter(id -> catalog.quiz(id).isPresent()).toList();
    }

    @Test
    void theContentHasQuizItemsOfEveryFormat() {
        List<QuizType> types = quizIds().stream().map(id -> catalog.quiz(id).orElseThrow().type()).distinct().toList();

        assertThat(types).containsExactlyInAnyOrder(QuizType.values());
    }

    @Test
    void noQuizAnswerOrExplanationIsSentBeforeSubmitting() throws Exception {
        assertThat(quizIds()).isNotEmpty();
        for (String id : quizIds()) {
            String single = mvc.perform(get("/api/v1/questions/" + id))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertNoAnswerLeak(id, single);
        }
        String list = mvc.perform(get("/api/v1/questions"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        for (String id : quizIds()) {
            assertNoAnswerLeak(id, list);
        }
    }

    // What a learner can read: the text values. Field names, numbers, booleans and nulls are structure, so an answer of
    // "2", "false" or "null" is not given away by a time limit or an empty field. Version lists are left out too: a
    // list such as 8, 11, 17, 21 does not say which one is meant.
    private static String readableText(JsonNode node) {
        if (node.isTextual()) {
            return node.asText() + "\n";
        }
        StringBuilder text = new StringBuilder();
        if (node.isObject()) {
            node.properties().stream().filter(field -> !"versions".equals(field.getKey()))
                    .forEach(field -> text.append(readableText(field.getValue())));
        } else {
            node.forEach(child -> text.append(readableText(child)));
        }
        return text.toString();
    }

    private void assertNoAnswerLeak(String id, String body) throws Exception {
        QuizKey key = catalog.quiz(id).orElseThrow();
        JsonNode root = json.readTree(body);
        JsonNode item = root;
        if (root.isArray()) {
            item = null;
            for (JsonNode candidate : root) {
                if (id.equals(candidate.path("id").asText())) {
                    item = candidate;
                }
            }
        }
        assertThat(item).as("%s is in the response", id).isNotNull();
        JsonNode quiz = item.path("quiz");
        // "explanation" also appears on every example object in the existing schema, so only the quiz block is checked.
        assertThat(quiz.has("explanation")).as("%s quiz.explanation", id).isFalse();
        assertThat(quiz.has("answer")).as("%s quiz.answer", id).isFalse();
        assertThat(quiz.has("accepted_answers")).as("%s quiz.accepted_answers", id).isFalse();
        assertThat(body).as("%s keys", id)
                .doesNotContain("\"correctIndexes\"", "\"correctAnswers\"", "\"trueFalseAnswer\"", "\"acceptedAnswers\"");
        assertThat(body).as("%s explanation text", id).doesNotContain(key.explanation());
        if (key.type() == QuizType.FILL_BLANK) {
            for (String accepted : key.acceptedAnswers()) {
                // Whole-token match, as the hidden-test check does, so "0" inside "2026-12-01" or "3.0" is not a leak.
                java.util.regex.Pattern token = java.util.regex.Pattern.compile(
                        "(?<![\\w.])" + java.util.regex.Pattern.quote(accepted) + "(?![\\w.])");
                // Only this item's JSON: the list response holds every item, and other items may use the same word.
                assertThat(token.matcher(readableText(item)).find()).as("%s accepted answer %s", id, accepted).isFalse();
            }
        }
    }

    @Test
    void theLearnerViewOfAQuizHasChoicesAndNoAnswerKey() throws Exception {
        mvc.perform(get("/api/v1/questions/" + MCQ))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answerMode").value("QUIZ"))
                .andExpect(jsonPath("$.type").value("MCQ"))
                .andExpect(jsonPath("$.timeLimitMinutes").value(2))
                .andExpect(jsonPath("$.quiz.options.length()").value(4))
                .andExpect(jsonPath("$.quiz.explanation").doesNotExist())
                .andExpect(jsonPath("$.quiz.answer").doesNotExist());
    }

    @Test
    void aCorrectAnswerIsGradedRecordedAndExplained() throws Exception {
        QuizKey key = catalog.quiz(MCQ).orElseThrow();
        int correct = key.correctIndexes().iterator().next();

        MvcResult result = mvc.perform(post("/api/v1/questions/" + MCQ + "/submissions")
                        .principal(() -> "alice").contentType("application/json")
                        .content("{\"answer\":" + correct + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.passedAll").value(true))
                .andExpect(jsonPath("$.passed").value(1))
                .andExpect(jsonPath("$.explanation").value(key.explanation()))
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).contains(key.correctAnswers().get(0));
        assertThat(recorded).singleElement().satisfies(e -> {
            assertThat(e.type()).isEqualTo(EventType.SUBMISSION_PASSED);
            assertThat(e.questionId()).isEqualTo(MCQ);
            assertThat(e.skillId()).isEqualTo(catalog.find(MCQ).orElseThrow().skills().get(0));
        });
    }

    @Test
    void aWrongAnswerIsRecordedAsAFailure() throws Exception {
        QuizKey key = catalog.quiz(MCQ).orElseThrow();
        int wrong = (key.correctIndexes().iterator().next() + 1) % key.options().size();

        mvc.perform(post("/api/v1/questions/" + MCQ + "/submissions")
                        .principal(() -> "alice").contentType("application/json")
                        .content("{\"answer\":" + wrong + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.failed").value(1));

        assertThat(recorded).singleElement().satisfies(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_FAILED));
    }

    @Test
    void everyQuizFormatIsGradedWithItsOwnAnswerShape() throws Exception {
        for (String id : quizIds()) {
            QuizKey key = catalog.quiz(id).orElseThrow();
            String answer = json.writeValueAsString(correctAnswer(key));

            mvc.perform(post("/api/v1/questions/" + id + "/submissions")
                            .principal(() -> "alice").contentType("application/json")
                            .content("{\"answer\":" + answer + "}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.correct").value(true));
        }
        assertThat(recorded).hasSize(quizIds().size()).allSatisfy(e ->
                assertThat(e.type()).isEqualTo(EventType.SUBMISSION_PASSED));
    }

    @Test
    void malformedAnswersAreRejectedAndNotRecorded() throws Exception {
        String[] bodies = {"{}", "{\"answer\":null}", "{\"answer\":\"1\"}", "{\"answer\":99}", "{\"answer\":[]}"};
        for (String body : bodies) {
            mvc.perform(post("/api/v1/questions/" + MCQ + "/submissions")
                            .principal(() -> "alice").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest());
        }
        assertThat(recorded).isEmpty();
    }

    @Test
    void codeCannotBeSentToAQuizAndAnswersCannotBeSentToCode() throws Exception {
        mvc.perform(post("/api/v1/questions/" + MCQ + "/submissions")
                        .principal(() -> "alice").contentType("application/json")
                        .content("{\"code\":\"class Solution {}\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/questions/java-004-two-sum/submissions")
                        .principal(() -> "alice").contentType("application/json")
                        .content("{\"answer\":0}"))
                .andExpect(status().isBadRequest());
        assertThat(recorded).isEmpty();
    }

    @Test
    void unknownQuizIsNotFound() throws Exception {
        mvc.perform(post("/api/v1/questions/java-nope/submissions")
                        .principal(() -> "alice").contentType("application/json")
                        .content("{\"answer\":0}"))
                .andExpect(status().isNotFound());
    }

    /** The correct answer in the shape each format expects. */
    private static Object correctAnswer(QuizKey key) {
        return switch (key.type()) {
            case MCQ, OUTPUT_PREDICTION -> key.correctIndexes().iterator().next();
            case MULTI_SELECT -> List.copyOf(key.correctIndexes());
            case TRUE_FALSE -> key.trueFalseAnswer();
            case FILL_BLANK -> key.acceptedAnswers().get(0);
        };
    }
}
