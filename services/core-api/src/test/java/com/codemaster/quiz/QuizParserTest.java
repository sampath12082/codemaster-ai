package com.codemaster.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

class QuizParserTest {

    /** A quiz item with the given type, statement and quiz block. The block is flow style, two-space indented. */
    private static Map<String, Object> item(String type, String statement, String quizBlock) {
        String yaml = "id: quiz-test-item\n"
                + "technology: JAVA\n"
                + "versions: [\"21\"]\n"
                + "type: " + type + "\n"
                + "difficulty: EASY\n"
                + "title: Test item\n"
                + "skills: [core]\n"
                + "objectives: [Test the parser.]\n"
                + "statement: \"" + statement + "\"\n"
                + "grader: quiz\n"
                + "status: PUBLISHED\n"
                + "quiz:\n" + quizBlock;
        return new Yaml().load(yaml);
    }

    private static final String THREE = "  options: [\"Alpha\", \"Beta\", \"Gamma\"]\n";
    private static final String EXPLAIN = "  explanation: \"Because.\"\n";

    @Test
    void parsesAnMcqKeyAndItsLearnerView() {
        QuizKey key = QuizParser.parse(item("MCQ", "Pick one.", THREE + "  answer: 1\n" + EXPLAIN));

        assertThat(key.type()).isEqualTo(QuizType.MCQ);
        assertThat(key.correctIndexes()).containsExactly(1);
        assertThat(key.correctAnswers()).containsExactly("Beta");
        assertThat(key.explanation()).isEqualTo("Because.");
        assertThat(QuizParser.view(item("MCQ", "Pick one.", THREE + "  answer: 1\n" + EXPLAIN)).options())
                .containsExactly("Alpha", "Beta", "Gamma");
    }

    @Test
    void theLearnerViewNeverCarriesTheAnswerOrExplanation() {
        Map<String, Object> raw = item("MCQ", "Pick one.", THREE + "  answer: 2\n" + EXPLAIN);

        QuizView view = QuizParser.view(raw);

        assertThat(view.toString()).doesNotContain("Because.", "explanation", "answer");
        assertThat(QuizView.class.getRecordComponents()).extracting(c -> c.getName())
                .containsExactly("options", "snippet", "fixedOrder");
    }

    @Test
    void optionsKeepTheirOrderOnlyWhenTheTextDependsOnIt() {
        String byPosition = THREE + "  answer: 1\n  explanation: \"The first option is wrong.\"\n";
        String byAbove = "  options: [\"Alpha\", \"Beta\", \"All of the above\"]\n  answer: 2\n" + EXPLAIN;

        assertThat(QuizParser.view(item("MCQ", "Pick one.", byPosition)).fixedOrder()).isTrue();
        assertThat(QuizParser.view(item("MCQ", "Pick one.", byAbove)).fixedOrder()).isTrue();
        assertThat(QuizParser.view(item("MCQ", "Pick one.", THREE + "  answer: 1\n" + EXPLAIN)).fixedOrder()).isFalse();
    }

    @Test
    void nonQuizItemsHaveNoKey() {
        Map<String, Object> raw = new Yaml().load("id: java-x\ntechnology: JAVA\ntype: CODING\ngrader: java-driver\n");

        assertThat(QuizParser.parse(raw)).isNull();
        assertThat(QuizParser.view(raw)).isNull();
    }

    @Test
    void multiSelectNeedsTwoCorrectAndOneWrong() {
        QuizKey key = QuizParser.parse(item("MULTI_SELECT", "Pick all.",
                "  options: [\"A\", \"B\", \"C\", \"D\"]\n  answer: [2, 0]\n" + EXPLAIN));

        assertThat(key.correctIndexes()).containsExactly(0, 2);
        assertThatThrownBy(() -> QuizParser.parse(item("MULTI_SELECT", "Pick all.",
                "  options: [\"A\", \"B\", \"C\", \"D\"]\n  answer: [1]\n" + EXPLAIN)))
                .hasMessageContaining("at least 2 correct");
        assertThatThrownBy(() -> QuizParser.parse(item("MULTI_SELECT", "Pick all.",
                "  options: [\"A\", \"B\", \"C\"]\n  answer: [0, 1, 2]\n" + EXPLAIN)))
                .hasMessageContaining("at least 1 wrong");
        assertThatThrownBy(() -> QuizParser.parse(item("MULTI_SELECT", "Pick all.",
                "  options: [\"A\", \"B\", \"C\", \"D\"]\n  answer: [1, 1]\n" + EXPLAIN)))
                .hasMessageContaining("twice");
    }

    @Test
    void rejectsAnswerIndexesOutOfRange() {
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.", THREE + "  answer: 3\n" + EXPLAIN)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("quiz-test-item")
                .hasMessageContaining("0 to 2");
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.", THREE + "  answer: -1\n" + EXPLAIN)))
                .hasMessageContaining("answer must be an option index");
    }

    @Test
    void rejectsDuplicateOptionsIgnoringCaseAndSpacing() {
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.",
                "  options: [\"Yes\", \" yes \", \"No\"]\n  answer: 0\n" + EXPLAIN)))
                .hasMessageContaining("duplicate option");
    }

    @Test
    void rejectsTooFewOrTooManyOptions() {
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.",
                "  options: [\"A\", \"B\"]\n  answer: 0\n" + EXPLAIN)))
                .hasMessageContaining("3 to 6");
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.",
                "  options: [\"A\", \"B\", \"C\", \"D\", \"E\", \"F\", \"G\"]\n  answer: 0\n" + EXPLAIN)))
                .hasMessageContaining("3 to 6");
    }

    @Test
    void explanationIsRequired() {
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.", THREE + "  answer: 0\n")))
                .hasMessageContaining("explanation is required");
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.",
                THREE + "  answer: 0\n  explanation: \"   \"\n")))
                .hasMessageContaining("explanation is required");
    }

    @Test
    void trueFalseNeedsABooleanAnswer() {
        QuizKey key = QuizParser.parse(item("TRUE_FALSE", "Is it so?", "  answer: false\n" + EXPLAIN));

        assertThat(key.trueFalseAnswer()).isFalse();
        assertThat(key.correctAnswers()).containsExactly("False");
        assertThatThrownBy(() -> QuizParser.parse(item("TRUE_FALSE", "Is it so?", "  answer: \"true\"\n" + EXPLAIN)))
                .hasMessageContaining("true or false");
    }

    @Test
    void fillBlankNeedsExactlyOneBlankAndNoAnswerInTheStatement() {
        QuizKey key = QuizParser.parse(item("FILL_BLANK", "A ____ session keeps no state.",
                "  accepted_answers: [\"stateless\", \"Stateless mode\"]\n" + EXPLAIN));
        assertThat(key.acceptedAnswers()).containsExactly("stateless", "Stateless mode");

        assertThatThrownBy(() -> QuizParser.parse(item("FILL_BLANK", "No blank here.",
                "  accepted_answers: [\"x\"]\n" + EXPLAIN)))
                .hasMessageContaining("exactly one blank");
        assertThatThrownBy(() -> QuizParser.parse(item("FILL_BLANK", "A ____ and a ____.",
                "  accepted_answers: [\"x\"]\n" + EXPLAIN)))
                .hasMessageContaining("exactly one blank");
        assertThatThrownBy(() -> QuizParser.parse(item("FILL_BLANK", "A stateless ____ keeps no state.",
                "  accepted_answers: [\"stateless\"]\n" + EXPLAIN)))
                .hasMessageContaining("appears in the statement");
    }

    @Test
    void fillBlankRejectsDuplicateAcceptedAnswersAfterNormalising() {
        assertThatThrownBy(() -> QuizParser.parse(item("FILL_BLANK", "A ____ session.",
                "  accepted_answers: [\"Stateless\", \"  stateless \"]\n" + EXPLAIN)))
                .hasMessageContaining("duplicate accepted answer");
    }

    @Test
    void outputPredictionNeedsASnippet() {
        assertThatThrownBy(() -> QuizParser.parse(item("OUTPUT_PREDICTION", "What prints?",
                THREE + "  answer: 0\n" + EXPLAIN)))
                .hasMessageContaining("snippet");
        QuizKey key = QuizParser.parse(item("OUTPUT_PREDICTION", "What prints?",
                THREE + "  answer: 0\n  snippet: \"System.out.println(1);\"\n" + EXPLAIN));
        assertThat(QuizParser.view(item("OUTPUT_PREDICTION", "What prints?",
                THREE + "  answer: 0\n  snippet: \"System.out.println(1);\"\n" + EXPLAIN)).snippet())
                .isEqualTo("System.out.println(1);");
        assertThat(key.type()).isEqualTo(QuizType.OUTPUT_PREDICTION);
    }

    @Test
    void unknownKeysAndMismatchedFieldsAreRejected() {
        assertThatThrownBy(() -> QuizParser.parse(item("MCQ", "Pick one.",
                THREE + "  answer: 0\n  hint: \"x\"\n" + EXPLAIN)))
                .hasMessageContaining("unknown key hint");
        assertThatThrownBy(() -> QuizParser.parse(item("TRUE_FALSE", "Is it so?",
                THREE + "  answer: true\n" + EXPLAIN)))
                .hasMessageContaining("unknown key options");
    }

    @Test
    void aQuizTypeNeedsTheQuizGrader() {
        Map<String, Object> raw = item("MCQ", "Pick one.", THREE + "  answer: 0\n" + EXPLAIN);
        raw.put("grader", "java-driver");

        assertThatThrownBy(() -> QuizParser.parse(raw)).hasMessageContaining("grader: quiz");
    }

    @Test
    void theTypeMustBeAQuizType() {
        assertThatThrownBy(() -> QuizParser.parse(item("CODING", "Pick one.", THREE + "  answer: 0\n" + EXPLAIN)))
                .hasMessageContaining("MCQ, MULTI_SELECT");
    }

    @Test
    void acceptedAnswersKeepTheAuthorsWordingForDisplay() {
        QuizKey key = QuizParser.parse(item("FILL_BLANK", "Use ____ here.",
                "  accepted_answers: [\"Two Phase Commit\", \"2PC\"]\n" + EXPLAIN));

        assertThat(key.correctAnswers()).containsExactly("Two Phase Commit");
        assertThat(Set.copyOf(key.acceptedAnswers())).containsExactlyInAnyOrder("Two Phase Commit", "2PC");
    }
}
