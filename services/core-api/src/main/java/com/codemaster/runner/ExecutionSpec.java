package com.codemaster.runner;

import java.util.List;

/**
 * Everything the runner needs to execute one submission.
 *
 * @param image    pinned container image chosen from the technology version (for example eclipse-temurin:21)
 * @param language language of {@code code}
 * @param code     learner's source code
 * @param tests    test cases to run, sample or hidden
 * @param limits   resource limits for the run
 * @param entryMethod method the driver calls on the learner's class, for example {@code sumOfDigits}
 */
public record ExecutionSpec(
        String image,
        Language language,
        String code,
        List<TestCase> tests,
        Limits limits,
        String entryMethod) {

    public ExecutionSpec {
        if (image == null || image.isBlank()) {
            throw new IllegalArgumentException("image is required");
        }
        if (language == null) {
            throw new IllegalArgumentException("language is required");
        }
        if (code == null) {
            throw new IllegalArgumentException("code is required");
        }
        if (tests == null || tests.isEmpty()) {
            throw new IllegalArgumentException("at least one test case is required");
        }
        if (limits == null) {
            throw new IllegalArgumentException("limits are required");
        }
        if (entryMethod == null || !entryMethod.matches("[A-Za-z_][A-Za-z0-9_]*")) {
            throw new IllegalArgumentException("entryMethod must be a plain identifier");
        }
        tests = List.copyOf(tests);
    }
}
