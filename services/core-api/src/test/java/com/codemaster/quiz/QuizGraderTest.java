package com.codemaster.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.practice.AttemptService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

class QuizGraderTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String EXPLAIN = "  explanation: \"Because.\"\n";

    private static QuizKey key(String type, String statement, String quizBlock) {
        String yaml = "id: quiz-grade-test\ntechnology: JAVA\nversions: [\"21\"]\ntype: " + type
                + "\ndifficulty: EASY\ntitle: T\nskills: [core]\nobjectives: [o]\nstatement: \"" + statement
                + "\"\ngrader: quiz\nstatus: PUBLISHED\nquiz:\n" + quizBlock;
        Map<String, Object> raw = new Yaml().load(yaml);
        return QuizParser.parse(raw);
    }

    private static JsonNode json(String text) throws Exception {
        return JSON.readTree(text);
    }

    private static final String FOUR = "  options: [\"A\", \"B\", \"C\", \"D\"]\n";

    @Test
    void mcqIsCorrectOnlyForTheCorrectIndex() throws Exception {
        QuizKey k = key("MCQ", "Pick.", FOUR + "  answer: 2\n" + EXPLAIN);

        assertThat(QuizGrader.grade(k, json("2"))).isTrue();
        assertThat(QuizGrader.grade(k, json("0"))).isFalse();
        assertThat(QuizGrader.grade(k, json("3"))).isFalse();
    }

    @Test
    void mcqRejectsMalformedAnswers() throws Exception {
        QuizKey k = key("MCQ", "Pick.", FOUR + "  answer: 2\n" + EXPLAIN);

        for (String bad : new String[] {"\"2\"", "true", "2.0", "[2]", "4", "-1", "null"}) {
            JsonNode node = bad.equals("null") ? JSON.nullNode() : json(bad);
            assertThatThrownBy(() -> QuizGrader.grade(k, node))
                    .as("answer %s", bad)
                    .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        }
        assertThatThrownBy(() -> QuizGrader.grade(k, null))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
    }

    @Test
    void multiSelectNeedsExactlyTheCorrectSet() throws Exception {
        QuizKey k = key("MULTI_SELECT", "Pick all.", FOUR + "  answer: [0, 2]\n" + EXPLAIN);

        assertThat(QuizGrader.grade(k, json("[0, 2]"))).isTrue();
        assertThat(QuizGrader.grade(k, json("[2, 0]"))).as("order does not matter").isTrue();
        assertThat(QuizGrader.grade(k, json("[0]"))).as("a missing right option").isFalse();
        assertThat(QuizGrader.grade(k, json("[0, 1, 2]"))).as("an extra wrong option").isFalse();
        assertThat(QuizGrader.grade(k, json("[1, 3]"))).isFalse();
    }

    @Test
    void multiSelectRejectsMalformedSelections() throws Exception {
        QuizKey k = key("MULTI_SELECT", "Pick all.", FOUR + "  answer: [0, 2]\n" + EXPLAIN);

        for (String bad : new String[] {"[]", "[0, 0]", "[0, 4]", "[\"0\"]", "[0.0, 2]", "2", "{}", "[null]"}) {
            JsonNode node = json(bad);
            assertThatThrownBy(() -> QuizGrader.grade(k, node))
                    .as("selection %s", bad)
                    .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        }
    }

    @Test
    void trueFalseAcceptsOnlyABoolean() throws Exception {
        QuizKey k = key("TRUE_FALSE", "Is it?", "  answer: true\n" + EXPLAIN);

        assertThat(QuizGrader.grade(k, json("true"))).isTrue();
        assertThat(QuizGrader.grade(k, json("false"))).isFalse();
        for (String bad : new String[] {"\"true\"", "1", "0", "[true]"}) {
            JsonNode node = json(bad);
            assertThatThrownBy(() -> QuizGrader.grade(k, node))
                    .as("answer %s", bad)
                    .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        }
    }

    @Test
    void fillBlankIgnoresCaseAndRunsOfSpacesOnly() throws Exception {
        QuizKey k = key("FILL_BLANK", "Use a ____ bean.", "  accepted_answers: [\"singleton\", \"Stateful helper\"]\n" + EXPLAIN);

        assertThat(QuizGrader.grade(k, json("\"singleton\""))).isTrue();
        assertThat(QuizGrader.grade(k, json("\"  SINGLETON \""))).as("case and outer spaces").isTrue();
        assertThat(QuizGrader.grade(k, json("\"stateful    helper\""))).as("inner runs of spaces").isTrue();
        assertThat(QuizGrader.grade(k, json("\"singletons\""))).as("a different word").isFalse();
        assertThat(QuizGrader.grade(k, json("\"singleton.\""))).as("punctuation counts").isFalse();
        assertThat(QuizGrader.grade(k, json("\"stateful-helper\""))).as("a hyphen is not a space").isFalse();
    }

    @Test
    void fillBlankRejectsBlankNonTextAndLongAnswers() throws Exception {
        QuizKey k = key("FILL_BLANK", "Use a ____ bean.", "  accepted_answers: [\"singleton\"]\n" + EXPLAIN);

        for (String bad : new String[] {"\"\"", "\"   \"", "5", "[\"singleton\"]", "null"}) {
            JsonNode node = bad.equals("null") ? JSON.nullNode() : json(bad);
            assertThatThrownBy(() -> QuizGrader.grade(k, node))
                    .as("answer %s", bad)
                    .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        }
        String tooLong = "x".repeat(QuizGrader.MAX_BLANK_CHARS + 1);
        JsonNode longNode = json("\"" + tooLong + "\"");
        assertThatThrownBy(() -> QuizGrader.grade(k, longNode))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
    }

    @Test
    void normaliseCollapsesWhitespaceAndLowerCases() {
        assertThat(QuizGrader.normalize("  Two   Phase\tCommit ")).isEqualTo("two phase commit");
    }
}
