package com.codemaster.runner;

import java.util.List;

/**
 * One expected result of a SQL exercise: the rows the query must return, and whether their order counts.
 * Expected rows stay on the server and never reach the container.
 */
public record SqlTest(List<List<String>> rows, boolean ordered, boolean hidden) {

    public SqlTest {
        rows = rows == null ? List.of() : rows.stream().map(List::copyOf).toList();
    }
}
