package com.codemaster.runner;

import java.util.List;

/**
 * Everything the runner needs to grade one SQL submission.
 *
 * @param image  SQL Server image
 * @param code   the learner's T-SQL
 * @param setup  the question's schema and data, run before the learner's query
 * @param tests  expected results, compared on the server
 * @param limits resource limits for the container, which also has to start SQL Server
 */
public record SqlExecutionSpec(String image, String code, String setup, List<SqlTest> tests, Limits limits) {

    public SqlExecutionSpec {
        if (image == null || image.isBlank()) {
            throw new IllegalArgumentException("image is required");
        }
        if (code == null) {
            throw new IllegalArgumentException("code is required");
        }
        if (setup == null || setup.isBlank()) {
            throw new IllegalArgumentException("setup is required");
        }
        if (tests == null || tests.isEmpty()) {
            throw new IllegalArgumentException("at least one test is required");
        }
        if (limits == null) {
            throw new IllegalArgumentException("limits are required");
        }
        tests = List.copyOf(tests);
    }
}
