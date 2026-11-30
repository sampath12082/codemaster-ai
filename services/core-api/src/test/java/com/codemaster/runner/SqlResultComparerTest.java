package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class SqlResultComparerTest {

    @Test
    void parsesPipeSeparatedRowsAndIgnoresMessages() {
        String output = "Two Sum|1\n  Sum of Digits | 2 \n\n(2 rows affected)\n";

        assertThat(SqlResultComparer.parse(output)).containsExactly(
                List.of("Two Sum", "1"), List.of("Sum of Digits", "2"));
    }

    @Test
    void orderedComparisonRequiresTheSameOrder() {
        List<List<String>> expected = List.of(List.of("a"), List.of("b"));
        List<List<String>> reversed = List.of(List.of("b"), List.of("a"));

        assertThat(SqlResultComparer.matches(expected, expected, true)).isTrue();
        assertThat(SqlResultComparer.matches(expected, reversed, true)).isFalse();
    }

    @Test
    void unorderedComparisonIgnoresOrderButKeepsDuplicates() {
        List<List<String>> expected = List.of(List.of("a"), List.of("b"));
        List<List<String>> reversed = List.of(List.of("b"), List.of("a"));
        List<List<String>> duplicated = List.of(List.of("a"), List.of("a"));

        assertThat(SqlResultComparer.matches(expected, reversed, false)).isTrue();
        assertThat(SqlResultComparer.matches(expected, duplicated, false)).isFalse();
    }

    @Test
    void rowCountMismatchFails() {
        assertThat(SqlResultComparer.matches(List.of(List.of("a")), List.of(), false)).isFalse();
    }
}
