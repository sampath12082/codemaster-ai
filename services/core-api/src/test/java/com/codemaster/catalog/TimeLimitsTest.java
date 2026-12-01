package com.codemaster.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class TimeLimitsTest {

    @ParameterizedTest
    @CsvSource({
            "JAVA, EASY, 10",
            "JAVA, MEDIUM, 20",
            "JAVA, HARD, 35",
            "PYTHON, EASY, 10",
            "PYTHON, MEDIUM, 20",
            "PYTHON, HARD, 35",
            "SQL_SERVER, EASY, 10",
            "SQL_SERVER, MEDIUM, 20",
            "SQL_SERVER, HARD, 35",
            "SPRING_BOOT, EASY, 15",
            "SPRING_BOOT, MEDIUM, 30",
            "SPRING_BOOT, HARD, 45",
    })
    void defaults_follow_the_technology_and_difficulty_table(String technology, String difficulty, int minutes) {
        assertThat(TimeLimits.defaultMinutes(technology, difficulty, false)).isEqualTo(minutes);
    }

    @ParameterizedTest
    @CsvSource({"AWS, MEDIUM, 20", "ENGINEERING_MANAGEMENT, HARD, 35"})
    void technologies_outside_the_table_use_the_java_column(String technology, String difficulty, int minutes) {
        assertThat(TimeLimits.defaultMinutes(technology, difficulty, false)).isEqualTo(minutes);
    }

    @ParameterizedTest
    @ValueSource(strings = {"JAVA", "SPRING_BOOT", "AWS"})
    void written_answers_are_fifteen_minutes_whatever_the_technology(String technology) {
        assertThat(TimeLimits.defaultMinutes(technology, "HARD", true)).isEqualTo(15);
        assertThat(TimeLimits.defaultMinutes(technology, "EASY", true)).isEqualTo(15);
    }

    @Test
    void an_unknown_difficulty_is_rejected() {
        assertThatThrownBy(() -> TimeLimits.defaultMinutes("JAVA", "TRIVIAL", false))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void an_override_replaces_the_default_in_both_directions() {
        assertThat(TimeLimits.effective(25, "JAVA", "EASY", false)).isEqualTo(25);
        assertThat(TimeLimits.effective(5, "SPRING_BOOT", "HARD", false)).isEqualTo(5);
        assertThat(TimeLimits.effective(120, "JAVA", "EASY", true)).isEqualTo(120);
    }

    @Test
    void with_no_override_the_default_is_used() {
        assertThat(TimeLimits.effective(null, "SPRING_BOOT", "MEDIUM", false)).isEqualTo(30);
        assertThat(TimeLimits.effective(null, "JAVA", "EASY", true)).isEqualTo(15);
    }

    @Test
    void absent_override_reads_as_null() {
        assertThat(TimeLimits.parseOverride(null)).isNull();
    }

    @Test
    void whole_numbers_from_one_to_one_eighty_are_accepted() {
        assertThat(TimeLimits.parseOverride(1)).isEqualTo(1);
        assertThat(TimeLimits.parseOverride(180)).isEqualTo(180);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "181", "-5"})
    void numbers_outside_the_range_are_rejected(String value) {
        assertThatThrownBy(() -> TimeLimits.parseOverride(Integer.parseInt(value)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("1 to 180");
    }

    @Test
    void fractions_strings_and_booleans_are_rejected() {
        assertThatThrownBy(() -> TimeLimits.parseOverride(10.5)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TimeLimits.parseOverride("10")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TimeLimits.parseOverride(Boolean.TRUE)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void quiz_questions_default_to_two_minutes_and_output_prediction_to_three() {
        assertThat(TimeLimits.quizDefaultMinutes("MCQ")).isEqualTo(2);
        assertThat(TimeLimits.quizDefaultMinutes("MULTI_SELECT")).isEqualTo(2);
        assertThat(TimeLimits.quizDefaultMinutes("TRUE_FALSE")).isEqualTo(2);
        assertThat(TimeLimits.quizDefaultMinutes("FILL_BLANK")).isEqualTo(2);
        assertThat(TimeLimits.quizDefaultMinutes("OUTPUT_PREDICTION")).isEqualTo(3);
    }

    @Test
    void an_override_beats_the_quiz_default() {
        assertThat(TimeLimits.effectiveForQuiz(null, "OUTPUT_PREDICTION")).isEqualTo(3);
        assertThat(TimeLimits.effectiveForQuiz(5, "OUTPUT_PREDICTION")).isEqualTo(5);
        assertThat(TimeLimits.effectiveForQuiz(1, "MCQ")).isEqualTo(1);
    }
}
